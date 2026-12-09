import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from './base-api.service';
import { rakamsizArama, tanimListeParametreleri } from './tanim-liste-parametreleri';
import { API } from '../constants/api-endpoints';
import {
  ApiResult,
  PaginatedList,
  SoforDto,
  SoforEkleIstegi,
  SoforGuncelleIstegi,
  TanimListeSuzgeci,
} from '../../shared/models/index';

/**
 * Şoför tanımlarının API istemcisi (arac-sofor-tanimlari: R liste, W ekleme, güncelleme ve kimlik silme).
 * TC kimlik numarası yalnız ekleme/güncelleme gövdesinde taşınır; adrese, sorguya ya da tarayıcı deposuna yazılmaz.
 */
@Injectable({ providedIn: 'root' })
export class SoforService extends BaseApiService {
  /**
   * Sayfalı liste; arama yalnız ad soyadda yapılır. Arama metnindeki rakamlar atılır: TC kimlik numarası sorgu
   * parametresi olarak hiç gönderilmez (adres sunucu ve vekil kayıtlarına düşer).
   */
  liste(suzgec: TanimListeSuzgeci): Observable<ApiResult<PaginatedList<SoforDto>>> {
    const params = tanimListeParametreleri({ ...suzgec, arama: rakamsizArama(suzgec.arama ?? '') });
    return this.get<PaginatedList<SoforDto>>(API.SOFOR.LISTE, { params });
  }

  /** Yeni şoför; aynı TC kimlik no varsa 409. */
  ekle(istek: SoforEkleIstegi): Observable<ApiResult<SoforDto>> {
    return this.post<SoforDto>(API.SOFOR.EKLE, istek);
  }

  /**
   * Şoförü günceller. `tcKimlikNo` boşsa gövdeye hiç konmaz: sunucu alan gelmediğinde kayıtlı kimliği değiştirmez;
   * boş metin göndermek bu anlamı taşımaz.
   */
  guncelle(id: number, istek: SoforGuncelleIstegi): Observable<ApiResult<SoforDto>> {
    const { tcKimlikNo, ...govde } = istek;
    const tc = tcKimlikNo?.trim();
    return this.put<SoforDto>(API.SOFOR.GUNCELLE(id), tc ? { ...govde, tcKimlikNo: tc } : govde);
  }

  /** Pasif şoförün TC kimlik numarasını kalıcı siler; aktif şoförde ya da kayıt arada değiştiyse 409. */
  kimlikSil(id: number, version: number): Observable<ApiResult<SoforDto>> {
    return this.post<SoforDto>(API.SOFOR.KIMLIK_SIL(id), { version });
  }
}
