import { HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../constants/api-endpoints';
import {
  ApiResult,
  GridSeferBaglanabilirSuzgeci,
  GridSeferDetayi,
  GridSeferGuncelleIstegi,
  GridSeferKayitBaglaIstegi,
  GridSeferListeSuzgeci,
  GridSeferOlusturIstegi,
  GridSeferOzeti,
  GridSeferRaporBicimi,
  GridSeferRaporSuzgeci,
  GridSeferSecenegi,
  GridSeferSecenekleri,
  GridSeferYolaCiktiIstegi,
  GridSevkKaydi,
  PaginatedList,
} from '../../shared/models/index';
import { SessionManager } from '../managers/session.manager';
import { BaseApiService } from './base-api.service';

/**
 * Sevk penceresinde son seçilen seferin tarayıcı deposundaki anahtar öneki; anahtar oturumdaki kullanıcının kimliğiyle
 * tamamlanır (`3k_grid_son_sefer:<kullaniciId>`). Yalnız sefer kimliği tutulur.
 */
export const SON_GRID_SEFERI_ANAHTARI = '3k_grid_son_sefer';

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

/** GET api/grid-seferleri/{id}/baglanabilir-kayitlar sorgusu: sayfa ve boyut her istekte, arama yalnız doluysa. */
export function gridSeferBaglanabilirParametreleri(suzgec: GridSeferBaglanabilirSuzgeci): HttpParams {
  const params = new HttpParams().set('sayfa', suzgec.sayfa ?? 1).set('boyut', suzgec.boyut ?? 25);
  const arama = suzgec.arama?.trim();
  return arama ? params.set('arama', arama) : params;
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
 * Grid seferlerinin API istemcisi. Liste, detay, sefer raporu ve dönem raporu grid-seferleri R; sefer komutları, kayıt
 * bağlama ve seçenekler W; irsaliye PDF'i grid-sefer-irsaliye R ister. Açık sefer listesi (sevk penceresi) Grid
 * modüllerinden birinin W'si ya da grid-seferleri R ile okunur. Sefer komutları onaya bağlı değildir (202 yok); sürüm
 * uyuşmazlığı ve durum kuralları 409 döner. Dosya uçları `HttpResponse<Blob>` döndürür: dosya adı `Content-Disposition`
 * başlığındadır, hata gövdesi Blob içindedir (`downloadErrorMessage`).
 */
@Injectable({ providedIn: 'root' })
export class GridSeferService extends BaseApiService {
  private readonly session = inject(SessionManager);

  liste(suzgec: GridSeferListeSuzgeci): Observable<ApiResult<PaginatedList<GridSeferOzeti>>> {
    return this.get<PaginatedList<GridSeferOzeti>>(API.GRID_SEFER.LISTE, { params: gridSeferListeParametreleri(suzgec) });
  }

  /** Sevkte seçilebilen seferler: Yukleniyor (en yeni önce), ardından çıkışı son 30 gün içindeki Yolda seferler. */
  acikSeferler(): Observable<ApiResult<GridSeferSecenegi[]>> {
    return this.get<GridSeferSecenegi[]>(API.GRID_SEFER.ACIK);
  }

  /** Sefer penceresindeki araç ve şoför seçenekleri (yalnız aktif araçlar, aktif ve kimliği kayıtlı şoförler). */
  secenekler(): Observable<ApiResult<GridSeferSecenekleri>> {
    return this.get<GridSeferSecenekleri>(API.GRID_SEFER.SECENEKLER);
  }

  detay(id: number): Observable<ApiResult<GridSeferDetayi>> {
    return this.get<GridSeferDetayi>(API.GRID_SEFER.DETAY(id));
  }

  olustur(istek: GridSeferOlusturIstegi): Observable<ApiResult<GridSeferDetayi>> {
    return this.post<GridSeferDetayi>(API.GRID_SEFER.OLUSTUR, istek);
  }

  guncelle(id: number, istek: GridSeferGuncelleIstegi): Observable<ApiResult<GridSeferDetayi>> {
    return this.put<GridSeferDetayi>(API.GRID_SEFER.GUNCELLE(id), istek);
  }

  /** Ekranda görülen kalem sayısı ve toplam miktarla gönderilir: sefere arada kalem eklendi/çıkarıldıysa 409. */
  yolaCikti(id: number, istek: GridSeferYolaCiktiIstegi): Observable<ApiResult<GridSeferDetayi>> {
    return this.post<GridSeferDetayi>(API.GRID_SEFER.YOLA_CIKTI(id), istek);
  }

  iptal(id: number, gerekce: string, version: number): Observable<ApiResult<GridSeferDetayi>> {
    return this.post<GridSeferDetayi>(API.GRID_SEFER.IPTAL(id), { gerekce, version });
  }

  /** Sefere bağlanabilecek sefersiz, geri alınmamış kayıtlar (en yeni sevk önce; sunucu sayfalı). */
  baglanabilirKayitlar(id: number, suzgec: GridSeferBaglanabilirSuzgeci): Observable<ApiResult<PaginatedList<GridSevkKaydi>>> {
    return this.get<PaginatedList<GridSevkKaydi>>(API.GRID_SEFER.BAGLANABILIR_KAYITLAR(id), {
      params: gridSeferBaglanabilirParametreleri(suzgec),
    });
  }

  /** Seçilen sefersiz kayıtları sefere bağlar; miktar, durum ve teslim değişmez. Sürüm ya da kayıt uymazsa 409. */
  kayitBagla(id: number, istek: GridSeferKayitBaglaIstegi): Observable<ApiResult<GridSeferDetayi>> {
    return this.post<GridSeferDetayi>(API.GRID_SEFER.KAYIT_BAGLA(id), istek);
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

  /**
   * Oturumdaki kullanıcının son seçtiği sefer; kayıt yoksa, okunamazsa, bozuksa ya da oturumda kullanıcı kimliği
   * yoksa null (kimliksiz hatırlama yapılmaz).
   */
  sonSeciliSefer(): number | null {
    try {
      const anahtar = this.sonSeferAnahtari();
      if (!anahtar) return null;
      const deger = Number(localStorage.getItem(anahtar));
      return Number.isInteger(deger) && deger > 0 ? deger : null;
    } catch {
      return null;
    }
  }

  /**
   * Son seçilen seferi oturumdaki kullanıcı için hatırlar; null seçimi siler. Kullanıcı kimliği yoksa ya da depo
   * kullanılamıyorsa sessizce vazgeçilir.
   */
  sonSeciliSeferiKaydet(id: number | null): void {
    try {
      const anahtar = this.sonSeferAnahtari();
      if (!anahtar) return;
      if (id) localStorage.setItem(anahtar, String(id));
      else localStorage.removeItem(anahtar);
    } catch {
      // Depo kapalı ya da dolu: seçim yalnız bu sayfada kalır.
    }
  }

  /** Kullanıcıya özel depo anahtarı; oturumda geçerli kullanıcı kimliği yoksa null. */
  private sonSeferAnahtari(): string | null {
    const kullaniciId = this.session.getUser()?.id;
    return kullaniciId && kullaniciId > 0 ? `${SON_GRID_SEFERI_ANAHTARI}:${kullaniciId}` : null;
  }
}
