"use strict";
// Встроенные функции Понятного → функции среды выполнения на «Низе».
const B = {
  "спроси": "b_sprosi", "число": "b_chislo", "строка": "b_stroka", "логическое": "b_logicheskoe", "длина": "b_dlina",
  "добавь": "b_dobav", "убери": "b_uberi", "случайное": "b_sluchajnoe", "округли": "b_okrugli", "корень": "b_koren",
  "модуль": "b_modul", "большими": "b_bolshimi", "маленькими": "b_malenkimi", "соедини": "b_soedini", "от": "b_ot",
  "тип": "b_tip", "сумма": "b_summa", "макс": "b_maks", "мин": "b_min", "целое": "b_celoe", "степень": "b_stepen",
  "время": "b_vremya", "дата_сейчас": "b_data_sejchas", "пауза": "b_pauza", "формат_числа": "b_format_chisla",
  "синус": "b_sinus", "косинус": "b_kosinus", "тангенс": "b_tangens", "арктангенс": "b_arktangens",
  "экспонента": "b_eksponenta", "логарифм": "b_logarifm", "вниз": "b_vniz", "вверх": "b_vverh",
  "прочитай_файл": "b_prochitaj_fajl", "запиши_файл": "b_zapishi_fajl", "допиши_файл": "b_dopishi_fajl",
  "файл_есть": "b_fajl_est", "список_файлов": "b_spisok_fajlov", "удали_файл": "b_udali_fajl", "создай_папку": "b_sozdaj_papku",
  "открой": "b_otkroj", "выход": "b_vyhod", "проверь": "b_prover", "множество": "b_mnozhestvo", "нацело": "b_nacelo",
  "экземпляр": "b_ekzemplyar", "символ": "b_simvol", "код": "b_kod",
  "бит_и": "b_bit_i", "бит_или": "b_bit_ili", "бит_искл": "b_bit_iskl", "бит_не": "b_bit_ne",
  "сдвиг_влево": "b_sdvig_vlevo", "сдвиг_вправо": "b_sdvig_vpravo", "сдвиг_вправо_без_знака": "b_sdvig_vpravo_bez_znaka",
  "нумеруй": "b_numeruj", "попарно": "b_poparno", "размер": "b_razmer", "sizeof": "b_razmer", "формат": "b_format", "printf": "b_format",
  "приложить_подорожник": "b_prilozhit_podorozhnik", "сделать_вид_что_так_и_задумано": "b_sdelat_vid", "интеграл": "b_integral",
  "короче_склифосовский": "b_koroche", "брюки_превращаются": "b_bryuki", "цигель_цигель": "b_cigel", "миелофон": "b_mielofon",
  "замуровали_демоны": "b_zamurovali", "смутные_сомнения": "b_smutnye", "крылатые_качели": "b_kachel", "электроник": "b_elektronik",
  "ну_погоди": "b_nu_pogodi", "в_json": "b_v_json", "окно": "b_okno", "залей": "b_zalej", "прямоугольник": "b_pryamougolnik", "круг": "b_krug", "линия": "b_liniya", "рисуй_текст": "b_risuj_tekst", "картинка": "b_kartinka", "каждый_кадр": "b_kazhdyj_kadr", "клавиша": "b_klavisha_2d", "мышь": "b_mysh_2d", "при_клике": "b_pri_klike", "при_клавише": "b_pri_klavishe", "стоп_игра": "b_stop_igra", "кнопка": "b_knopka", "надпись": "b_nadpis", "поле_ввода": "b_pole_vvoda", "значение_поля": "b_znachenie_polya", "задай_текст": "b_zadaj_tekst", "пищи": "b_pishchi", "ширина_экрана": "b_shirina_ekrana", "высота_экрана": "b_vysota_ekrana", "г3_окно": "b_g3_okno", "г3_шейдер": "b_g3_shejder", "г3_меш": "b_g3_mesh", "г3_рисовать": "b_g3_risuj", "г3_использовать": "b_g3_ispolzovat", "г3_униформа": "b_g3_uniforma", "г3_униформа_целое": "b_g3_uniforma_c", "г3_текстура": "b_g3_tekstura", "г3_текстура_файл": "b_g3_tekstura_fajl", "г3_текстура_слот": "b_g3_tekstura_slot", "г3_очистить": "b_g3_ochistit", "г3_режим": "b_g3_rezhim", "г3_цикл": "b_g3_cikl", "г3_стоп": "b_g3_stop", "г3_клавиша": "b_g3_klavisha", "г3_мышь": "b_g3_mysh", "г3_захват_мыши": "b_g3_zahvat", "г3_размер": "b_g3_razmer", "г3_время": "b_g3_vremya", "г3_снимок": "b_g3_snimok", "г3_текст": "b_g3_tekst", "г3_панель": "b_g3_panel", "г3_джойстик": "b_g3_dzhojstik", "г3_кнопка": "b_g3_knopka", "г3_тач": "b_g3_tach", "г3_звук": "b_g3_zvuk", "библиотека": "b_biblioteka", "внешняя_функция": "b_vneshnyaya", "функция_по_адресу": "b_funkciya_po_adresu", "по_адресу": "b_po_adresu", "обратный_вызов": "b_obratnyj_vyzov", "буфер": "b_bufer", "буфер_ф32": "b_bufer_f32", "буфер_ф64": "b_bufer_f64", "буфер_ц32": "b_bufer_i32", "буфер_ц16": "b_bufer_u16", "буфер_ц8": "b_bufer_u8", "из_json": "b_iz_json", "рэсси": "b_ressi", "пересекаются": "b_peresekayutsya",
};
// Чего нет в нативной сборке (понятная ошибка при сборке).
const NO = {
};
for (const g of ["уведомление", "вибрация", "открой_ссылку", "скопируй_в_буфер", "прочитай_буфер", "информация_устройства",
  "заряд_батареи", "сеть_доступна", "открой_настройки"]) NO[g] = "функции телефона доступны только в приложении для Android/iOS";
module.exports = { B, NO };
