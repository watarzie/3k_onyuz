import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { BaseApiService } from './base-api.service';
import { metinEkle, sayiEkle } from './http-parametreleri';
import { API } from '../constants/api-endpoints';
import { ApiResult, UcKUrunDto, UcKDurumGuncelleDto, TopluTamGeldiDto, UcKDurumSifirlaDto, UcKIsListesiDto, UcKTopluSecimDto, ProjedenKarsilamaKaynakDto } from '../../shared/models/index';
import {
  UcKKarsilamaGecmisiDto, UcKKarsilamaParams, UcKSahaUrunleriDto, UcKSahaUrunleriParams,
} from '../../shared/models/index';

/**
 * UcKController:
 *  GET  /api/uck/{projeId}/urunler
 *  GET  /api/uck/{projeId}/projeden-karsilama-kaynaklari?kaynakProjeId=
 *  GET  /api/uck/saha/urunler, GET /api/uck/saha/karsilama (3K Sahası okumaları)
 *  PUT  /api/uck/durum-guncelle
 *  PUT  /api/uck/durum-sifirla
 *  POST /api/uck/toplu-tam-geldi
 */
@Injectable({ providedIn: 'root' })
export class UcKService {
  private api = inject(BaseApiService);

  private uckGuncellendi = new Subject<void>();
  public uckGuncellendi$ = this.uckGuncellendi.asObservable();
  private channel = new BroadcastChannel('uck_sync_channel');

  constructor() {
    this.channel.onmessage = (event) => {
      if (event.data === 'UCK_UPDATED') {
        this.uckGuncellendi.next();
      }
    };
  }

  notifyUckUpdated() {
    this.uckGuncellendi.next();
    this.channel.postMessage('UCK_UPDATED');
  }

  getUrunler(projeId: number, sandikId?: number | null, sandikNo?: string | null): Observable<ApiResult<UcKUrunDto[]>> {
    const endpoint = API.UCK.URUNLER(projeId);
    const query = new URLSearchParams();
    if (sandikId && sandikId > 0) query.set('sandikId', String(sandikId));
    if (sandikNo?.trim()) query.set('sandikNo', sandikNo.trim());
    const queryString = query.toString();
    const url = queryString ? `${endpoint}?${queryString}` : endpoint;

    return this.api.get<UcKUrunDto[]>(url);
  }

  /** Projeden karşılama için kaynak projedeki ürünler; hedef projenin 3K yazma izniyle açılır. */
  getProjedenKarsilamaKaynaklari(hedefProjeId: number, kaynakProjeId: number): Observable<ApiResult<ProjedenKarsilamaKaynakDto[]>> {
    const query = new URLSearchParams({ kaynakProjeId: String(kaynakProjeId) });
    return this.api.get<ProjedenKarsilamaKaynakDto[]>(`${API.UCK.PROJEDEN_KARSILAMA_KAYNAKLARI(hedefProjeId)}?${query}`);
  }

  getIsListesi(params: { page?: number; pageSize?: number; isTipi?: string; projeId?: number | null; sadeceBugun?: boolean } = {}): Observable<ApiResult<UcKIsListesiDto>> {
    const query = new URLSearchParams();
    query.set('page', String(params.page ?? 1));
    query.set('pageSize', String(params.pageSize ?? 25));

    if (params.isTipi && params.isTipi !== 'all') {
      query.set('isTipi', params.isTipi);
    }

    if (params.projeId) {
      query.set('projeId', String(params.projeId));
    }

    if (params.sadeceBugun) {
      query.set('sadeceBugun', 'true');
    }

    return this.api.get<UcKIsListesiDto>(`${API.UCK.IS_LISTESI}?${query.toString()}`);
  }

  /** 3K Sahası: 3K'daki ürünler (sevk edilmemiş, 3K miktarı > 0; proje tipinden bağımsız, sunucu sayfalı) ve özet. */
  getSahaUrunleri(params: UcKSahaUrunleriParams = {}): Observable<ApiResult<UcKSahaUrunleriDto>> {
    let query = new HttpParams()
      .set('pageNumber', String(params.pageNumber ?? 1))
      .set('pageSize', String(params.pageSize ?? 25));
    // Varsayılan kapsam ("tumu") sunucudadır; yalnız diğeri yazılır.
    if (params.kapsam && params.kapsam !== 'tumu') query = query.set('kapsam', params.kapsam);
    query = metinEkle(query, 'arama', params.arama);
    query = sayiEkle(query, 'projeTipiId', params.projeTipiId);
    query = sayiEkle(query, 'projeId', params.projeId);
    query = sayiEkle(query, 'ucKDurumuId', params.ucKDurumuId);
    query = metinEkle(query, 'siralama', params.siralama);
    if (params.azalan) query = query.set('azalan', 'true');
    query = metinEkle(query, 'karsilamaBaslangic', params.karsilamaBaslangic);
    query = metinEkle(query, 'karsilamaBitis', params.karsilamaBitis);
    return this.api.get<UcKSahaUrunleriDto>(API.UCK.SAHA_URUNLER, { params: query });
  }

  /** 3K Sahası: karşılama hareketleri (canlı + arşiv; varsayılan son 30 gün) ve personel özeti, sunucu sayfalı. */
  getKarsilamaKayitlari(params: UcKKarsilamaParams = {}): Observable<ApiResult<UcKKarsilamaGecmisiDto>> {
    let query = new HttpParams()
      .set('pageNumber', String(params.pageNumber ?? 1))
      .set('pageSize', String(params.pageSize ?? 25));
    query = metinEkle(query, 'baslangic', params.baslangic);
    query = metinEkle(query, 'bitis', params.bitis);
    // Varsayılan tür ("karsilama") sunucudadır; yalnız diğerleri yazılır.
    if (params.tur && params.tur !== 'karsilama') query = query.set('tur', params.tur);
    query = sayiEkle(query, 'kullaniciId', params.kullaniciId);
    query = sayiEkle(query, 'projeId', params.projeId);
    query = metinEkle(query, 'arama', params.arama);
    return this.api.get<UcKKarsilamaGecmisiDto>(API.UCK.SAHA_KARSILAMA, { params: query });
  }

  durumGuncelle(dto: UcKDurumGuncelleDto): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.UCK.DURUM_GUNCELLE, dto);
  }

  durumSifirla(dto: UcKDurumSifirlaDto): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.UCK.DURUM_SIFIRLA, dto);
  }

  topluTamGeldi(dto: TopluTamGeldiDto): Observable<ApiResult<unknown>> {
    return this.api.post<unknown>(API.UCK.TOPLU_TAM_GELDI, dto);
  }

  topluTedarikci(dto: TopluTamGeldiDto): Observable<ApiResult<unknown>> {
    return this.api.post<unknown>(API.UCK.TOPLU_TEDARIKCI, dto);
  }

  /** Toplu 3K durumu sıfırlama (geri alma) */
  topluSifirla(dto: { projeId: number; cekiSatiriIdler: number[]; secimler?: UcKTopluSecimDto[]; aciklama?: string }): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.UCK.TOPLU_SIFIRLA, dto);
  }
}
