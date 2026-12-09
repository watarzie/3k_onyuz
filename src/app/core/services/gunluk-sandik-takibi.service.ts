import { HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../constants/api-endpoints';
import {
  ApiResult, GunlukSandikListeIstegi, GunlukSandikRaporBicimi, GunlukSandikSatiriDto,
  GunlukSandikTakibiOzetiDto, GunlukSandikTakibiSuzgeci, PaginatedList, SandikKaliteKontrolDto,
} from '../../shared/models/index';
import { BaseApiService } from './base-api.service';

/** Ortak süzgeç: `tarih` her zaman, `projeId` yalnız seçiliyse. */
export function gunlukSandikSuzgecParametreleri(suzgec: GunlukSandikTakibiSuzgeci): HttpParams {
  let params = new HttpParams().set('tarih', suzgec.tarih);
  if (suzgec.projeId) params = params.set('projeId', suzgec.projeId);
  return params;
}

/**
 * Günlük Sandık Takibi API istemcisi (C-22). Bütün uçlar gunluk-sandik-takibi R ister; proje tipinden bağımsızdır,
 * görünmeyen projenin süzgeci 403 alır. Ekran salt okunurdur (komut ve 202 yoktur). Rapor `HttpResponse<Blob>`
 * döndürür: dosya adı `Content-Disposition` başlığında, hata gövdesi Blob içindedir (`downloadErrorMessage`).
 */
@Injectable({ providedIn: 'root' })
export class GunlukSandikTakibiService extends BaseApiService {
  /** Üç sayaç (Bekleyen her zaman şu an). */
  ozet(suzgec: GunlukSandikTakibiSuzgeci): Observable<ApiResult<GunlukSandikTakibiOzetiDto>> {
    return this.get<GunlukSandikTakibiOzetiDto>(API.GUNLUK_SANDIK_TAKIBI.OZET, {
      params: gunlukSandikSuzgecParametreleri(suzgec),
    });
  }

  /** Seçilen listenin istenen sayfası (sunucu sayfalı). */
  sandiklar(istek: GunlukSandikListeIstegi): Observable<ApiResult<PaginatedList<GunlukSandikSatiriDto>>> {
    const params = gunlukSandikSuzgecParametreleri(istek)
      .set('liste', istek.liste)
      .set('sayfa', istek.sayfa)
      .set('boyut', istek.boyut);
    return this.get<PaginatedList<GunlukSandikSatiriDto>>(API.GUNLUK_SANDIK_TAKIBI.SANDIKLAR, { params });
  }

  /** Sandığın madde sonuçları (salt okunur; aynı R izniyle, proje tipinin 3K izni istenmez). */
  kaliteDetayi(sandikId: number): Observable<ApiResult<SandikKaliteKontrolDto>> {
    return this.get<SandikKaliteKontrolDto>(API.GUNLUK_SANDIK_TAKIBI.SANDIK_KALITE(sandikId));
  }

  /** Günün raporu (PDF ya da Excel; iki biçim aynı içerik), ekranın süzgeciyle. */
  rapor(suzgec: GunlukSandikTakibiSuzgeci, format: GunlukSandikRaporBicimi): Observable<HttpResponse<Blob>> {
    const params = gunlukSandikSuzgecParametreleri(suzgec).set('format', format);
    return this.downloadFileResponse(API.GUNLUK_SANDIK_TAKIBI.RAPOR, { params });
  }
}
