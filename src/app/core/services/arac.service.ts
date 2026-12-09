import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from './base-api.service';
import { tanimListeParametreleri } from './tanim-liste-parametreleri';
import { API } from '../constants/api-endpoints';
import {
  ApiResult,
  AracDto,
  AracEkleIstegi,
  AracGuncelleIstegi,
  PaginatedList,
  TanimListeSuzgeci,
} from '../../shared/models/index';

/** Araç tanımlarının API istemcisi (arac-sofor-tanimlari: R liste, W ekleme ve güncelleme). */
@Injectable({ providedIn: 'root' })
export class AracService extends BaseApiService {
  liste(suzgec: TanimListeSuzgeci): Observable<ApiResult<PaginatedList<AracDto>>> {
    return this.get<PaginatedList<AracDto>>(API.ARAC.LISTE, { params: tanimListeParametreleri(suzgec) });
  }

  /** Yeni araç; aynı plaka varsa 409. */
  ekle(istek: AracEkleIstegi): Observable<ApiResult<AracDto>> {
    return this.post<AracDto>(API.ARAC.EKLE, istek);
  }

  /** Aracı günceller; `version` ekrandaki kaydın sürümüdür, kayıt arada değiştiyse 409. */
  guncelle(id: number, istek: AracGuncelleIstegi): Observable<ApiResult<AracDto>> {
    return this.put<AracDto>(API.ARAC.GUNCELLE(id), istek);
  }
}
