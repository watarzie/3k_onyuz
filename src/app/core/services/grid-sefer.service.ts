import { HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../constants/api-endpoints';
import {
  ApiResult,
  GridEklenebilirSefer,
  GridIrsaliyeOlusturIstegi,
  GridIrsaliyeyeEkleIstegi,
  GridSeferDetayi,
  GridSeferGuncelleIstegi,
  GridSeferListeSuzgeci,
  GridSeferOzeti,
  GridSeferRaporBicimi,
  GridSeferRaporSuzgeci,
  GridSeferSecenekleri,
  PaginatedList,
} from '../../shared/models/index';
import { BaseApiService } from './base-api.service';

/**
 * GET api/grid-seferleri sorgu parametreleri: `sayfa` ve `boyut` her istekte gider; durum, tarih aralığı ve arama
 * yalnız doluysa eklenir.
 */
export function gridSeferListeParametreleri(suzgec: GridSeferListeSuzgeci): HttpParams {
  const params = new HttpParams().set('sayfa', suzgec.sayfa ?? 1).set('boyut', suzgec.boyut ?? 25);
  return suzgecParametreleri(params, suzgec);
}

/** GET api/grid-seferleri/rapor/{format} sorgusu: listenin süzgeçleri (yalnız doluysa), sayfa ve boyut yok. */
export function gridSeferRaporParametreleri(suzgec: GridSeferRaporSuzgeci): HttpParams {
  return suzgecParametreleri(new HttpParams(), suzgec);
}

function suzgecParametreleri(params: HttpParams, suzgec: GridSeferRaporSuzgeci): HttpParams {
  if (suzgec.durum) params = params.set('durum', suzgec.durum);
  if (suzgec.baslangic) params = params.set('baslangic', suzgec.baslangic);
  if (suzgec.bitis) params = params.set('bitis', suzgec.bitis);
  const arama = suzgec.arama?.trim();
  if (arama) params = params.set('arama', arama);
  return params;
}

/**
 * Grid seferlerinin API istemcisi. Sefer yalnız Grid Sahası'nda irsaliye oluşturulunca açılır (sefer = irsaliye).
 * Liste, detay, sefer raporu, dönem raporu ve irsaliye Excel'i grid-seferleri R; irsaliye oluşturma, mevcut irsaliyeye
 * ek, eklenebilir seferler, seçenekler, düzenleme ve iptal W (irsaliye komutlarında sunucu ayrıca her satırın proje
 * tipinin Grid W'sini ister); irsaliye PDF'i grid-sefer-irsaliye R ister. Komutlar onaya bağlı değildir; ekranlar yine
 * de 202'yi `onayaAlindi` ile ayırır. Dosya uçları `HttpResponse<Blob>` döndürür: dosya adı `Content-Disposition`
 * başlığındadır, hata gövdesi Blob içindedir (`downloadErrorMessage`).
 */
@Injectable({ providedIn: 'root' })
export class GridSeferService extends BaseApiService {
  liste(suzgec: GridSeferListeSuzgeci): Observable<ApiResult<PaginatedList<GridSeferOzeti>>> {
    return this.get<PaginatedList<GridSeferOzeti>>(API.GRID_SEFER.LISTE, { params: gridSeferListeParametreleri(suzgec) });
  }

  /** İrsaliye ve düzenleme pencerelerindeki araç ve şoför seçenekleri (aktif araçlar, aktif ve kimlikli şoförler). */
  secenekler(): Observable<ApiResult<GridSeferSecenekleri>> {
    return this.get<GridSeferSecenekleri>(API.GRID_SEFER.SECENEKLER);
  }

  detay(id: number): Observable<ApiResult<GridSeferDetayi>> {
    return this.get<GridSeferDetayi>(API.GRID_SEFER.DETAY(id));
  }

  /**
   * İrsaliye oluşturur (= sefer, doğrudan Yolda). Hepsi ya da hiçbiri: engelde 400/409 ve satır/kayıt bazında `issues`.
   * Aynı `islemAnahtari` ve aynı gövdeyle tekrar gönderim aynı seferi döndürür.
   */
  irsaliyeOlustur(istek: GridIrsaliyeOlusturIstegi): Observable<ApiResult<GridSeferDetayi>> {
    return this.post<GridSeferDetayi>(API.GRID_SEFER.IRSALIYE_OLUSTUR, istek);
  }

  /** "Mevcut irsaliyeye ekle" için çıkışı son 30 gün içindeki Yolda seferler. */
  eklenebilirSeferler(): Observable<ApiResult<GridEklenebilirSefer[]>> {
    return this.get<GridEklenebilirSefer[]>(API.GRID_SEFER.EKLENEBILIR);
  }

  /** Mevcut irsaliyeye ek; revizyon bir artar. Kurallar ve engel yanıtı irsaliye oluşturmayla aynıdır. */
  irsaliyeyeEkle(id: number, istek: GridIrsaliyeyeEkleIstegi): Observable<ApiResult<GridSeferDetayi>> {
    return this.post<GridSeferDetayi>(API.GRID_SEFER.IRSALIYEYE_EKLE(id), istek);
  }

  /** Araç, şoför ve açıklama; Yolda seferde araç ya da şoför değişirse irsaliye revizyonu bir artar (açıklama artırmaz). */
  guncelle(id: number, istek: GridSeferGuncelleIstegi): Observable<ApiResult<GridSeferDetayi>> {
    return this.put<GridSeferDetayi>(API.GRID_SEFER.GUNCELLE(id), istek);
  }

  iptal(id: number, gerekce: string, version: number): Observable<ApiResult<GridSeferDetayi>> {
    return this.post<GridSeferDetayi>(API.GRID_SEFER.IPTAL(id), { gerekce, version });
  }

  /**
   * İrsaliye kalemleri Excel'i (TC yok). `revizyon` verilmezse tüm etkin kalemler; ≥ 1 verilirse yalnız o revizyonda
   * eklenenler.
   */
  irsaliyeExcel(id: number, revizyon?: number | null): Observable<HttpResponse<Blob>> {
    const params = revizyon != null && revizyon >= 1 ? new HttpParams().set('revizyon', revizyon) : undefined;
    return this.downloadFileResponse(API.GRID_SEFER.IRSALIYE_EXCEL(id), params ? { params } : undefined);
  }

  /** İrsaliye PDF'i (yalnız Yolda seferde; tam TC içerir, grid-sefer-irsaliye R). */
  irsaliye(id: number): Observable<HttpResponse<Blob>> {
    return this.downloadFileResponse(API.GRID_SEFER.IRSALIYE(id));
  }

  /** Tek sefer raporu PDF'i (TC'siz; her durumda). */
  seferRaporu(id: number): Observable<HttpResponse<Blob>> {
    return this.downloadFileResponse(API.GRID_SEFER.RAPOR(id));
  }

  /** Dönem raporu (PDF ya da Excel), listenin süzgeçleriyle. */
  donemRaporu(bicim: GridSeferRaporBicimi, suzgec: GridSeferRaporSuzgeci): Observable<HttpResponse<Blob>> {
    return this.downloadFileResponse(API.GRID_SEFER.DONEM_RAPORU(bicim), { params: gridSeferRaporParametreleri(suzgec) });
  }
}
