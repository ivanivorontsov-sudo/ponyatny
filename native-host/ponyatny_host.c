#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <errno.h>
#include <sys/stat.h>

#ifdef _WIN32
  #ifndef WIN32_LEAN_AND_MEAN
  #define WIN32_LEAN_AND_MEAN
  #endif
  #include <windows.h>
  #include <shellapi.h>
  #include <direct.h>
  #include <io.h>
  #include <process.h>
  #define PATH_SEP '\\'
  #define isatty _isatty
  #define fileno _fileno
#else
  #include <unistd.h>
  #include <dirent.h>
  #include <limits.h>
  #include <sys/wait.h>
  #define PATH_SEP '/'
#endif

#include "quickjs.h"

#ifdef _WIN32
/* Пути из JS приходят в UTF-8; fopen/stat в msvcrt ждут ANSI — переводим в UTF-16 и зовём широкие функции. */
static wchar_t *pon_wide(const char *u) {
  int n = MultiByteToWideChar(CP_UTF8, 0, u, -1, NULL, 0);
  if (n <= 0) return NULL;
  wchar_t *w = (wchar_t *)malloc((size_t)n * sizeof(wchar_t));
  if (w) MultiByteToWideChar(CP_UTF8, 0, u, -1, w, n);
  return w;
}
static char *pon_utf8(const wchar_t *w) {
  int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, NULL, 0, NULL, NULL);
  if (n <= 0) return NULL;
  char *u = (char *)malloc((size_t)n);
  if (u) WideCharToMultiByte(CP_UTF8, 0, w, -1, u, n, NULL, NULL);
  return u;
}
#define fopen(p, m) pon_wfopen(p, m)
static FILE *pon_wfopen(const char *p, const char *m) {
  wchar_t *wp = pon_wide(p), *wm = pon_wide(m);
  FILE *f = (wp && wm) ? _wfopen(wp, wm) : NULL;
  free(wp); free(wm);
  return f;
}
#define stat(p, st) pon_wstat(p, st)
static int pon_wstat(const char *p, struct stat *st) {
  wchar_t *wp = pon_wide(p);
  int r = wp ? _wstat(wp, (struct _stat *)st) : -1;
  free(wp);
  return r;
}
#endif

#include "ponyatny_core_embed.h"

static int g_exit_code = 0;
static int g_exited = 0;
static int g_argc = 0;

#ifdef _WIN32
#include <wchar.h>
static int pon_wmkdir(const char *p) { wchar_t *w = pon_wide(p); int r = w ? _wmkdir(w) : -1; free(w); return r; }
static int pon_wrmdir(const char *p) { wchar_t *w = pon_wide(p); int r = w ? _wrmdir(w) : -1; free(w); return r; }
static int pon_wremove(const char *p) { wchar_t *w = pon_wide(p); int r = w ? _wremove(w) : -1; free(w); return r; }
#define _mkdir(p) pon_wmkdir(p)
#define _rmdir(p) pon_wrmdir(p)
#define remove(p) pon_wremove(p)
#endif
#ifdef _WIN32
static const char *pon_fn(const wchar_t *w) { static char bufs[4][1024]; static int k = 0; k = (k + 1) & 3; char *u = pon_utf8(w); if (!u) return ""; snprintf(bufs[k], sizeof(bufs[k]), "%s", u); free(u); return bufs[k]; }
#endif
static char **g_argv = NULL;

static JSValue js_stdout_write(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 1) return JS_UNDEFINED;
  size_t len = 0;
  const char *s = JS_ToCStringLen(ctx, &len, argv[0]);
  if (!s) return JS_EXCEPTION;
  fwrite(s, 1, len, stdout);
  fflush(stdout);
  JS_FreeCString(ctx, s);
  return JS_UNDEFINED;
}

static JSValue js_stderr_write(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 1) return JS_UNDEFINED;
  size_t len = 0;
  const char *s = JS_ToCStringLen(ctx, &len, argv[0]);
  if (!s) return JS_EXCEPTION;
  fwrite(s, 1, len, stderr);
  fflush(stderr);
  JS_FreeCString(ctx, s);
  return JS_UNDEFINED;
}

static JSValue js_read_line(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val; (void)argc; (void)argv;
  size_t cap = 256, len = 0;
  char *buf = (char *)malloc(cap);
  if (!buf) return JS_ThrowOutOfMemory(ctx);
  int ch;
  while ((ch = fgetc(stdin)) != EOF) {
    if (ch == '\n') break;
    if (len + 1 >= cap) {
      cap *= 2;
      char *nb = (char *)realloc(buf, cap);
      if (!nb) { free(buf); return JS_ThrowOutOfMemory(ctx); }
      buf = nb;
    }
    buf[len++] = (char)ch;
  }
  if (ch == EOF && len == 0) { free(buf); return JS_NULL; }
  if (len > 0 && buf[len - 1] == '\r') len--;
  JSValue res = JS_NewStringLen(ctx, buf, len);
  free(buf);
  return res;
}

static JSValue js_read_file_utf8(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 1) return JS_ThrowTypeError(ctx, "path required");
  const char *p = JS_ToCString(ctx, argv[0]);
  if (!p) return JS_EXCEPTION;
  FILE *f = fopen(p, "rb");
  if (!f) {
    int e = errno;
    JS_FreeCString(ctx, p);
    return JS_ThrowInternalError(ctx, "cannot open file: %s", strerror(e));
  }
  fseek(f, 0, SEEK_END);
  long sz = ftell(f);
  if (sz < 0) sz = 0;
  fseek(f, 0, SEEK_SET);
  char *buf = (char *)malloc((size_t)sz + 1);
  if (!buf) { fclose(f); JS_FreeCString(ctx, p); return JS_ThrowOutOfMemory(ctx); }
  size_t n = fread(buf, 1, (size_t)sz, f);
  fclose(f);
  JS_FreeCString(ctx, p);
  JSValue res = JS_NewStringLen(ctx, buf, n);
  free(buf);
  return res;
}

static JSValue js_write_file_utf8(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 2) return JS_ThrowTypeError(ctx, "path and data required");
  const char *p = JS_ToCString(ctx, argv[0]);
  if (!p) return JS_EXCEPTION;
  size_t len = 0;
  const char *s = JS_ToCStringLen(ctx, &len, argv[1]);
  if (!s) { JS_FreeCString(ctx, p); return JS_EXCEPTION; }
  FILE *f = fopen(p, "wb");
  if (!f) {
    int e = errno;
    JS_FreeCString(ctx, s); JS_FreeCString(ctx, p);
    return JS_ThrowInternalError(ctx, "cannot write file: %s", strerror(e));
  }
  fwrite(s, 1, len, f);
  fclose(f);
  JS_FreeCString(ctx, s);
  JS_FreeCString(ctx, p);
  return JS_UNDEFINED;
}

static JSValue js_append_file_utf8(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 2) return JS_ThrowTypeError(ctx, "path and data required");
  const char *p = JS_ToCString(ctx, argv[0]);
  if (!p) return JS_EXCEPTION;
  size_t len = 0;
  const char *s = JS_ToCStringLen(ctx, &len, argv[1]);
  if (!s) { JS_FreeCString(ctx, p); return JS_EXCEPTION; }
  FILE *f = fopen(p, "ab");
  if (!f) {
    int e = errno;
    JS_FreeCString(ctx, s); JS_FreeCString(ctx, p);
    return JS_ThrowInternalError(ctx, "cannot append file: %s", strerror(e));
  }
  fwrite(s, 1, len, f);
  fclose(f);
  JS_FreeCString(ctx, s);
  JS_FreeCString(ctx, p);
  return JS_UNDEFINED;
}

static JSValue js_write_file_bytes(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 2) return JS_ThrowTypeError(ctx, "path and bytes required");
  const char *p = JS_ToCString(ctx, argv[0]);
  if (!p) return JS_EXCEPTION;
  size_t byte_offset = 0, byte_length = 0, bytes_per_element = 0;
  JSValue ab = JS_GetTypedArrayBuffer(ctx, argv[1], &byte_offset, &byte_length, &bytes_per_element);
  if (JS_IsException(ab)) { JS_FreeCString(ctx, p); return JS_EXCEPTION; }
  size_t ab_size = 0;
  uint8_t *ptr = JS_GetArrayBuffer(ctx, &ab_size, ab);
  JS_FreeValue(ctx, ab);
  if (!ptr) { JS_FreeCString(ctx, p); return JS_EXCEPTION; }
  FILE *f = fopen(p, "wb");
  if (!f) {
    int e = errno;
    JS_FreeCString(ctx, p);
    return JS_ThrowInternalError(ctx, "cannot write file: %s", strerror(e));
  }
  if (byte_length > 0) fwrite(ptr + byte_offset, 1, byte_length, f);
  fclose(f);
  JS_FreeCString(ctx, p);
  return JS_UNDEFINED;
}

static JSValue js_stat_info(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 1) return JS_NULL;
  const char *p = JS_ToCString(ctx, argv[0]);
  if (!p) return JS_EXCEPTION;
  struct stat st;
  if (stat(p, &st) != 0) { JS_FreeCString(ctx, p); return JS_NULL; }
  JS_FreeCString(ctx, p);
  JSValue o = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, o, "isFile", JS_NewBool(ctx, S_ISREG(st.st_mode)));
  JS_SetPropertyStr(ctx, o, "isDir", JS_NewBool(ctx, S_ISDIR(st.st_mode)));
  JS_SetPropertyStr(ctx, o, "size", JS_NewInt64(ctx, (int64_t)st.st_size));
  JS_SetPropertyStr(ctx, o, "ino", JS_NewInt64(ctx, (int64_t)st.st_ino));
  JS_SetPropertyStr(ctx, o, "dev", JS_NewInt64(ctx, (int64_t)st.st_dev));
  return o;
}

static JSValue js_readdir(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 1) return JS_ThrowTypeError(ctx, "path required");
  const char *p = JS_ToCString(ctx, argv[0]);
  if (!p) return JS_EXCEPTION;
  JSValue arr = JS_NewArray(ctx);
  uint32_t idx = 0;
#ifdef _WIN32
  size_t plen = strlen(p);
  char *pat = (char *)malloc(plen + 4);
  sprintf(pat, "%s\\*", p);
  WIN32_FIND_DATAW fd;
  wchar_t *wpat = pon_wide(pat);
  HANDLE h = wpat ? FindFirstFileW(wpat, &fd) : INVALID_HANDLE_VALUE;
  free(wpat);
  free(pat);
  if (h != INVALID_HANDLE_VALUE) {
    do {
      if (strcmp(pon_fn(fd.cFileName), ".") != 0 && strcmp(pon_fn(fd.cFileName), "..") != 0) {
        JS_SetPropertyUint32(ctx, arr, idx++, JS_NewString(ctx, pon_fn(fd.cFileName)));
      }
    } while (FindNextFileW(h, &fd));
    FindClose(h);
  }
#else
  DIR *d = opendir(p);
  if (d) {
    struct dirent *de;
    while ((de = readdir(d)) != NULL) {
      if (strcmp(de->d_name, ".") != 0 && strcmp(de->d_name, "..") != 0) {
        JS_SetPropertyUint32(ctx, arr, idx++, JS_NewString(ctx, de->d_name));
      }
    }
    closedir(d);
  }
#endif
  JS_FreeCString(ctx, p);
  return arr;
}

static int mkdir_one(const char *p) {
#ifdef _WIN32
  return _mkdir(p);
#else
  return mkdir(p, 0755);
#endif
}

static JSValue js_mkdirp(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 1) return JS_UNDEFINED;
  const char *p = JS_ToCString(ctx, argv[0]);
  if (!p) return JS_EXCEPTION;
  char *tmp = strdup(p);
  JS_FreeCString(ctx, p);
  if (!tmp) return JS_ThrowOutOfMemory(ctx);
  size_t len = strlen(tmp);
  for (size_t i = 1; i < len; i++) {
    if (tmp[i] == '/' || tmp[i] == '\\') {
      char saved = tmp[i];
      tmp[i] = '\0';
      if (strlen(tmp) > 0 && !(strlen(tmp) == 2 && tmp[1] == ':')) mkdir_one(tmp);
      tmp[i] = saved;
    }
  }
  mkdir_one(tmp);
  free(tmp);
  return JS_UNDEFINED;
}

static void rmrf_c(const char *p) {
  struct stat st;
  if (stat(p, &st) != 0) return;
  if (S_ISDIR(st.st_mode)) {
#ifdef _WIN32
    size_t plen = strlen(p);
    char *pat = (char *)malloc(plen + 4);
    sprintf(pat, "%s\\*", p);
    WIN32_FIND_DATAW fd;
    wchar_t *wpat = pon_wide(pat);
    HANDLE h = wpat ? FindFirstFileW(wpat, &fd) : INVALID_HANDLE_VALUE;
    free(wpat);
    free(pat);
    if (h != INVALID_HANDLE_VALUE) {
      do {
        if (strcmp(pon_fn(fd.cFileName), ".") != 0 && strcmp(pon_fn(fd.cFileName), "..") != 0) {
          char *sub = (char *)malloc(plen + strlen(pon_fn(fd.cFileName)) + 4);
          sprintf(sub, "%s\\%s", p, pon_fn(fd.cFileName));
          rmrf_c(sub);
          free(sub);
        }
      } while (FindNextFileW(h, &fd));
      FindClose(h);
    }
    _rmdir(p);
#else
    DIR *d = opendir(p);
    if (d) {
      struct dirent *de;
      size_t plen = strlen(p);
      while ((de = readdir(d)) != NULL) {
        if (strcmp(de->d_name, ".") != 0 && strcmp(de->d_name, "..") != 0) {
          char *sub = (char *)malloc(plen + strlen(de->d_name) + 4);
          sprintf(sub, "%s/%s", p, de->d_name);
          rmrf_c(sub);
          free(sub);
        }
      }
      closedir(d);
    }
    rmdir(p);
#endif
  } else {
    remove(p);
  }
}

static JSValue js_rmrf(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 1) return JS_UNDEFINED;
  const char *p = JS_ToCString(ctx, argv[0]);
  if (!p) return JS_EXCEPTION;
  rmrf_c(p);
  JS_FreeCString(ctx, p);
  return JS_UNDEFINED;
}

static JSValue js_chmod(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 2) return JS_UNDEFINED;
#ifndef _WIN32
  const char *p = JS_ToCString(ctx, argv[0]);
  int32_t mode = 0755;
  JS_ToInt32(ctx, &mode, argv[1]);
  if (p) { chmod(p, (mode_t)mode); JS_FreeCString(ctx, p); }
#else
  (void)ctx; (void)argv;
#endif
  return JS_UNDEFINED;
}

static JSValue js_cwd(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val; (void)argc; (void)argv;
  char buf[4096];
#ifdef _WIN32
  {
    wchar_t wb[4096];
    if (!_wgetcwd(wb, 4096)) return JS_NewString(ctx, ".");
    char *u = pon_utf8(wb);
    JSValue v = JS_NewString(ctx, u ? u : ".");
    free(u);
    return v;
  }
#else
  if (!getcwd(buf, sizeof(buf))) return JS_NewString(ctx, ".");
#endif
  return JS_NewString(ctx, buf);
}

static JSValue js_tmpdir(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val; (void)argc; (void)argv;
#ifdef _WIN32
  char buf[MAX_PATH];
  wchar_t wbuf[MAX_PATH];
  DWORD n = GetTempPathW(MAX_PATH, wbuf);
  if (n > 0 && n < MAX_PATH) { char *u = pon_utf8(wbuf); JSValue v = JS_NewString(ctx, u ? u : "C:\\Windows\\Temp"); free(u); return v; }
  return JS_NewString(ctx, "C:\\Windows\\Temp");
#else
  const char *t = getenv("TMPDIR");
  return JS_NewString(ctx, (t && *t) ? t : "/tmp");
#endif
}

static JSValue js_mkdtemp(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  const char *prefix = argc > 0 ? JS_ToCString(ctx, argv[0]) : NULL;
  char buf[4096];
#ifdef _WIN32
  unsigned int r = (unsigned int)GetTickCount() ^ (unsigned int)_getpid();
  snprintf(buf, sizeof(buf), "%s%06x", prefix ? prefix : "ponyatny-", r & 0xffffff);
  _mkdir(buf);
#else
  snprintf(buf, sizeof(buf), "%sXXXXXX", prefix ? prefix : "/tmp/ponyatny-");
  if (!mkdtemp(buf)) {
    if (prefix) JS_FreeCString(ctx, prefix);
    return JS_ThrowInternalError(ctx, "mkdtemp failed");
  }
#endif
  if (prefix) JS_FreeCString(ctx, prefix);
  return JS_NewString(ctx, buf);
}

static JSValue js_spawn_sync(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 2) return JS_ThrowTypeError(ctx, "cmd and args required");
  const char *cmd = JS_ToCString(ctx, argv[0]);
  if (!cmd) return JS_EXCEPTION;
  JSValue lenVal = JS_GetPropertyStr(ctx, argv[1], "length");
  uint32_t n = 0;
  JS_ToUint32(ctx, &n, lenVal);
  JS_FreeValue(ctx, lenVal);
  char **cargs = (char **)calloc(n + 2, sizeof(char *));
  cargs[0] = strdup(cmd);
  for (uint32_t i = 0; i < n; i++) {
    JSValue item = JS_GetPropertyUint32(ctx, argv[1], i);
    const char *s = JS_ToCString(ctx, item);
    cargs[i + 1] = strdup(s ? s : "");
    if (s) JS_FreeCString(ctx, s);
    JS_FreeValue(ctx, item);
  }
  int status = -1;
#ifdef _WIN32
  {
    /* UTF-8 -> UTF-16: запуск собранной программы с кириллицей в пути (например, временная папка пользователя «Иван»). */
    wchar_t *wcmd = pon_wide(cmd);
    wchar_t **wargs = (wchar_t **)calloc(n + 2, sizeof(wchar_t *));
    for (uint32_t i = 0; i <= n; i++) wargs[i] = pon_wide(cargs[i]);
    wargs[n + 1] = NULL;
    status = (wcmd && wargs) ? (int)_wspawnvp(_P_WAIT, wcmd, (const wchar_t *const *)wargs) : -1;
    for (uint32_t i = 0; i <= n; i++) free(wargs[i]);
    free(wargs);
    free(wcmd);
  }
#else
  pid_t pid = fork();
  if (pid == 0) {
    execvp(cmd, cargs);
    _exit(127);
  } else if (pid > 0) {
    int st = 0;
    if (waitpid(pid, &st, 0) > 0) {
      status = WIFEXITED(st) ? WEXITSTATUS(st) : 1;
    }
  }
#endif
  for (uint32_t i = 0; i <= n; i++) free(cargs[i]);
  free(cargs);
  JS_FreeCString(ctx, cmd);
  JSValue res = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, res, "status", JS_NewInt32(ctx, status));
  return res;
}

static JSValue js_env(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  if (argc < 1) return JS_UNDEFINED;
  const char *k = JS_ToCString(ctx, argv[0]);
  if (!k) return JS_EXCEPTION;
  const char *v = getenv(k);
  JS_FreeCString(ctx, k);
  return v ? JS_NewString(ctx, v) : JS_UNDEFINED;
}

static JSValue js_sleep_ms(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  double ms = 0;
  if (argc > 0) JS_ToFloat64(ctx, &ms, argv[0]);
  if (ms > 0) {
#ifdef _WIN32
    Sleep((DWORD)ms);
#else
    usleep((useconds_t)(ms * 1000.0));
#endif
  }
  return JS_UNDEFINED;
}

static JSValue js_exit(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  (void)this_val;
  int32_t code = 0;
  if (argc > 0) JS_ToInt32(ctx, &code, argv[0]);
  g_exit_code = code;
  g_exited = 1;
  return JS_ThrowInternalError(ctx, "__PON_EXIT__");
}

int main(int argc, char **argv) {
#ifdef _WIN32
  SetConsoleOutputCP(65001);
  SetConsoleCP(65001);
  /* Аргументы командной строки — из UTF-16, чтобы кириллица не зависела от кодовой страницы ANSI. */
  {
    int wargc = 0;
    wchar_t **wargv = CommandLineToArgvW(GetCommandLineW(), &wargc);
    if (wargv && wargc > 0) {
      char **uargv = (char **)calloc((size_t)wargc + 1, sizeof(char *));
      for (int i = 0; i < wargc; i++) uargv[i] = pon_utf8(wargv[i]);
      argv = uargv;
      argc = wargc;
      LocalFree(wargv);
    }
  }
#endif
  g_argc = argc;
  g_argv = argv;

  JSRuntime *rt = JS_NewRuntime();
  if (!rt) { fprintf(stderr, "Failed to create JS runtime\n"); return 1; }
  JS_SetMemoryLimit(rt, (size_t)512 * 1024 * 1024);
  JS_SetMaxStackSize(rt, (size_t)8 * 1024 * 1024);

  JSContext *ctx = JS_NewContext(rt);
  if (!ctx) { JS_FreeRuntime(rt); return 1; }

  JSValue global = JS_GetGlobalObject(ctx);
  JSValue host = JS_NewObject(ctx);

  JS_SetPropertyStr(ctx, host, "stdoutWrite", JS_NewCFunction(ctx, js_stdout_write, "stdoutWrite", 1));
  JS_SetPropertyStr(ctx, host, "stderrWrite", JS_NewCFunction(ctx, js_stderr_write, "stderrWrite", 1));
  JS_SetPropertyStr(ctx, host, "readLine", JS_NewCFunction(ctx, js_read_line, "readLine", 0));
  JS_SetPropertyStr(ctx, host, "readFileUtf8", JS_NewCFunction(ctx, js_read_file_utf8, "readFileUtf8", 1));
  JS_SetPropertyStr(ctx, host, "writeFileUtf8", JS_NewCFunction(ctx, js_write_file_utf8, "writeFileUtf8", 2));
  JS_SetPropertyStr(ctx, host, "appendFileUtf8", JS_NewCFunction(ctx, js_append_file_utf8, "appendFileUtf8", 2));
  JS_SetPropertyStr(ctx, host, "writeFileBytes", JS_NewCFunction(ctx, js_write_file_bytes, "writeFileBytes", 2));
  JS_SetPropertyStr(ctx, host, "stat", JS_NewCFunction(ctx, js_stat_info, "stat", 1));
  JS_SetPropertyStr(ctx, host, "readdir", JS_NewCFunction(ctx, js_readdir, "readdir", 1));
  JS_SetPropertyStr(ctx, host, "mkdirp", JS_NewCFunction(ctx, js_mkdirp, "mkdirp", 1));
  JS_SetPropertyStr(ctx, host, "rmrf", JS_NewCFunction(ctx, js_rmrf, "rmrf", 1));
  JS_SetPropertyStr(ctx, host, "chmod", JS_NewCFunction(ctx, js_chmod, "chmod", 2));
  JS_SetPropertyStr(ctx, host, "cwd", JS_NewCFunction(ctx, js_cwd, "cwd", 0));
  JS_SetPropertyStr(ctx, host, "tmpdir", JS_NewCFunction(ctx, js_tmpdir, "tmpdir", 0));
  JS_SetPropertyStr(ctx, host, "mkdtemp", JS_NewCFunction(ctx, js_mkdtemp, "mkdtemp", 1));
  JS_SetPropertyStr(ctx, host, "spawnSync", JS_NewCFunction(ctx, js_spawn_sync, "spawnSync", 2));
  JS_SetPropertyStr(ctx, host, "env", JS_NewCFunction(ctx, js_env, "env", 1));
  JS_SetPropertyStr(ctx, host, "sleepMs", JS_NewCFunction(ctx, js_sleep_ms, "sleepMs", 1));
  JS_SetPropertyStr(ctx, host, "exit", JS_NewCFunction(ctx, js_exit, "exit", 1));
  JS_SetPropertyStr(ctx, host, "isTTY", JS_NewBool(ctx, isatty(fileno(stdout)) != 0));
#ifdef _WIN32
  JS_SetPropertyStr(ctx, host, "platform", JS_NewString(ctx, "win32"));
#elif defined(__APPLE__)
  JS_SetPropertyStr(ctx, host, "platform", JS_NewString(ctx, "darwin"));
#else
  JS_SetPropertyStr(ctx, host, "platform", JS_NewString(ctx, "linux"));
#endif
#if defined(__x86_64__) || defined(_M_X64)
  JS_SetPropertyStr(ctx, host, "arch", JS_NewString(ctx, "x64"));
#elif defined(__aarch64__) || defined(_M_ARM64)
  JS_SetPropertyStr(ctx, host, "arch", JS_NewString(ctx, "arm64"));
#else
  JS_SetPropertyStr(ctx, host, "arch", JS_NewString(ctx, "unknown"));
#endif

  JSValue jsArgv = JS_NewArray(ctx);
  for (int i = 0; i < argc; i++) {
    JS_SetPropertyUint32(ctx, jsArgv, (uint32_t)i, JS_NewString(ctx, argv[i]));
  }
  JS_SetPropertyStr(ctx, host, "argv", jsArgv);
  JS_SetPropertyStr(ctx, host, "execPath", JS_NewString(ctx, argc > 0 ? argv[0] : "ponyatny"));

  JS_SetPropertyStr(ctx, global, "_pon_host", host);
  JS_FreeValue(ctx, global);

  JSValue val = JS_Eval(ctx, (const char *)PON_CORE_JS, PON_CORE_JS_LEN, "<ponyatny>", JS_EVAL_TYPE_GLOBAL);
  if (JS_IsException(val)) {
    if (!g_exited) {
      JSValue exc = JS_GetException(ctx);
      const char *str = JS_ToCString(ctx, exc);
      fprintf(stderr, "Внутренняя ошибка компилятора: %s\n", str ? str : "(unknown)");
      if (str) JS_FreeCString(ctx, str);
      JSValue stack = JS_GetPropertyStr(ctx, exc, "stack");
      if (!JS_IsUndefined(stack)) {
        const char *st = JS_ToCString(ctx, stack);
        if (st) { fprintf(stderr, "%s\n", st); JS_FreeCString(ctx, st); }
      }
      JS_FreeValue(ctx, stack);
      JS_FreeValue(ctx, exc);
      g_exit_code = 1;
    } else {
      JSValue exc = JS_GetException(ctx);
      JS_FreeValue(ctx, exc);
    }
  }
  JS_FreeValue(ctx, val);
  JS_FreeContext(ctx);
  JS_FreeRuntime(rt);
  return g_exit_code;
}
