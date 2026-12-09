import { HttpParams } from '@angular/common/http';
import { TanimListeSuzgeci } from '../../shared/models/index';

/**
 * Araç ve şoför listelerinin sorgu parametreleri: `sayfa` ve `boyut` her istekte gider; `arama` yalnız doluysa,
 * `pasifleriGoster` yalnız açıksa eklenir (sunucuda varsayılan: arama yok, pasifler gizli).
 */
export function tanimListeParametreleri(suzgec: TanimListeSuzgeci): HttpParams {
  let params = new HttpParams().set('sayfa', suzgec.sayfa ?? 1).set('boyut', suzgec.boyut ?? 25);
  const arama = suzgec.arama?.trim();
  if (arama) params = params.set('arama', arama);
  if (suzgec.pasifleriGoster) params = params.set('pasifleriGoster', true);
  return params;
}

/**
 * Arama metninden rakamları atar, boşlukları teke indirir. Şoför araması yalnız ad soyadda yapılır; kutuya yazılan
 * ya da yapıştırılan TC kimlik numarası böylece isteğin adresine (sorgu parametresine) hiç girmez.
 */
export function rakamsizArama(girdi: string): string {
  return girdi.replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim();
}
