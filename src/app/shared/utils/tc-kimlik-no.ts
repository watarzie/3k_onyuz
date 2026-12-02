/** TC kimlik numarasının hane sayısı. */
export const TC_KIMLIK_NO_UZUNLUGU = 11;

/**
 * TC kimlik no denetimi (sunucudaki kuralın aynası): 11 rakam, ilk hane 0 değil;
 * 10. hane = ((1, 3, 5, 7, 9. hanelerin toplamı) × 7 − (2, 4, 6, 8. hanelerin toplamı)) mod 10,
 * 11. hane = ilk 10 hanenin toplamı mod 10.
 *
 * Fark eksi çıktığında matematiksel mod alınır (sonuç 0–9). İstemci denetimi yalnız kullanıcıya erken uyarıdır;
 * kesin karar sunucunundur ve istemci sunucudan daha katı olmamalıdır.
 */
export function tcKimlikNoGecerli(deger: string): boolean {
  if (!/^[1-9]\d{10}$/.test(deger)) return false;
  const hane = Array.from(deger, Number);
  const tekler = hane[0] + hane[2] + hane[4] + hane[6] + hane[8];
  const ciftler = hane[1] + hane[3] + hane[5] + hane[7];
  const onuncu = (((tekler * 7 - ciftler) % 10) + 10) % 10;
  const onBirinci = (tekler + ciftler + hane[9]) % 10;
  return hane[9] === onuncu && hane[10] === onBirinci;
}

/** Girişten yalnız rakamları alır ve 11 haneyle sınırlar (yapıştırılan boşluk, tire vb. atılır). */
export function tcKimlikNoGirdisi(deger: string): string {
  return deger.replace(/\D/g, '').slice(0, TC_KIMLIK_NO_UZUNLUGU);
}

/**
 * Ekranda gösterilecek metindeki (hata, bildirim) 11 haneli rakam dizilerini yıldızlar. Sunucu mesajı girilen TC
 * kimlik numarasını yansıtsa bile numara ekrana yazılmaz. Harf, rakam ya da tireyle bitişik diziler (ör. takip
 * kodunun parçası) TC sayılmaz.
 */
export function tcMaskele(metin: string): string {
  return metin.replace(/(^|[^0-9A-Za-z-])\d{11}(?![0-9A-Za-z-])/g, (_, onceki: string) => `${onceki}${'*'.repeat(11)}`);
}
