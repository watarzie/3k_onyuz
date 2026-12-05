import { HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../constants/api-endpoints';
import {
  ApiResult,
  ProjeMuduruAdayi,
  ProjeMuduruDoldurIstegi,
  ProjeMuduruDoldurmaOnizlemesi,
  ProjeMuduruDoldurmaSonucu,
  ProjeMuduruDoldurmaSuzgeci,
  ProjeMuduruSecenegi,
  ProjeMuduruSecenekKapsami,
} from '../../shared/models/index';
import { BaseApiService } from './base-api.service';

/**
 * Proje müdürü uçları (ProjeController; müdür doğrudan sistem kullanıcısıdır): liste süzgecinin seçenekleri, atama
 * penceresinin kullanıcı adayları ve geçmiş projelere doldurma. Projeye atama/kaldırma `ProjeService.projeMuduruAta`.
 */
@Injectable({ providedIn: 'root' })
export class ProjeMuduruService extends BaseApiService {
  /**
   * Proje listesi süzgecinin seçenekleri (kapsamdaki projelerde müdür olan kullanıcılar). Kapsam, süzgecin bulunduğu
   * listenin isteğiyle aynı gönderilir.
   */
  secenekler(kapsam: ProjeMuduruSecenekKapsami = {}): Observable<ApiResult<ProjeMuduruSecenegi[]>> {
    let params = new HttpParams();
    if (kapsam.projeTipiId !== undefined) params = params.set('projeTipiId', kapsam.projeTipiId);
    if (kapsam.isSevkEdilen !== undefined) params = params.set('isSevkEdilen', kapsam.isSevkEdilen);
    return this.get<ProjeMuduruSecenegi[]>(API.PROJE.PROJE_MUDURU_SECENEKLERI, { params });
  }

  /** Atama penceresinin kullanıcı adayları; `arama` yalnız doluysa (kırpılmış) gider. Sunucu en fazla 50 döner. */
  adaylar(arama = ''): Observable<ApiResult<ProjeMuduruAdayi[]>> {
    let params = new HttpParams();
    const temiz = arama.trim();
    if (temiz) params = params.set('arama', temiz);
    return this.get<ProjeMuduruAdayi[]>(API.PROJE.PROJE_MUDURU_ADAYLARI, { params });
  }

  /**
   * Geçmiş projelere müdür doldurma önizlemesi: `sayfa` ve `boyut` her istekte, `durum` yalnız seçiliyse, `yenile` yalnız
   * true ise gider. `yenile=true` dosyaları yeniden tarar (ağır, hız sınırlı, 429); yoksa sunucu son taramadan sayfalar.
   */
  gecmisDoldurmaOnizle(suzgec: ProjeMuduruDoldurmaSuzgeci): Observable<ApiResult<ProjeMuduruDoldurmaOnizlemesi>> {
    let params = new HttpParams().set('sayfa', suzgec.sayfa ?? 1).set('boyut', suzgec.boyut ?? 25);
    if (suzgec.durum !== undefined && suzgec.durum !== null) params = params.set('durum', suzgec.durum);
    if (suzgec.yenile === true) params = params.set('yenile', true);
    return this.get<ProjeMuduruDoldurmaOnizlemesi>(API.PROJE.PROJE_MUDURU_DOLDURMA_ONIZLE, { params });
  }

  /** Önizlenen planı uygular; plan güncel değilse ya da başka doldurma sürüyorsa 409 ve hiçbir şey yazılmaz. */
  gecmisDoldur(istek: ProjeMuduruDoldurIstegi): Observable<ApiResult<ProjeMuduruDoldurmaSonucu>> {
    return this.post<ProjeMuduruDoldurmaSonucu>(API.PROJE.PROJE_MUDURU_DOLDURMA, istek);
  }
}
