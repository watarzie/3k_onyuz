import { HttpParams } from '@angular/common/http';

/** Boş/boşluk metin parametresi gönderilmez; değer kırpılır. */
export function metinEkle(
  query: HttpParams, ad: string, deger: string | null | undefined,
): HttpParams {
  const kirpik = deger?.trim();
  return kirpik ? query.set(ad, kirpik) : query;
}

/** Yalnız pozitif sayı gönderilir. */
export function sayiEkle(
  query: HttpParams, ad: string, deger: number | null | undefined,
): HttpParams {
  return deger && deger > 0 ? query.set(ad, String(deger)) : query;
}
