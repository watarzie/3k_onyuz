import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { BaseApiService } from './base-api.service';
import { API } from '../constants/api-endpoints';
import {
  AmbalajBagimsizSandikDto,
  AmbalajBagimsizSandikListelemeRequest,
  AmbalajBagimsizSandiklarSayfasiDto,
  AmbalajGrup,
  AmbalajIcSandikSablonDto,
  AmbalajIcSandikSablonKaydetRequest,
  AmbalajIlaveSandikAdayDto,
  AmbalajKullaniciSecenegiDto,
  AmbalajKalemKaydetRequest,
  AmbalajOzelSandikKaydetRequest,
  AmbalajProjeListelemeRequest,
  AmbalajProjeUretimDurumuApiResult,
  AmbalajProjeUretimDurumuSonucDto,
  AmbalajProjeUretimiGeriAlRequest,
  AmbalajPlanlamaProjeleriSayfasiDto,
  AmbalajSandikSecenegiDto,
  AmbalajTamamlananOlcuGuncelleRequest,
  AmbalajTamamlananOlcuGuncellemeSonucDto,
  AmbalajUretimKalemDto,
  AmbalajUretimPlanDto,
  ApiResult,
  OzelSandikTur,
} from '../../shared/models';

@Injectable({ providedIn: 'root' })
export class AmbalajService {
  private api = inject(BaseApiService);

  getProjeler(request: AmbalajProjeListelemeRequest = {
    grup: 1,
    pageNumber: 1,
    pageSize: 15,
  }): Observable<ApiResult<AmbalajPlanlamaProjeleriSayfasiDto>> {
    let params = new HttpParams()
      .set('grup', request.grup)
      .set('pageNumber', request.pageNumber)
      .set('pageSize', request.pageSize);
    if (request.arama?.trim()) params = params.set('arama', request.arama.trim());
    if (request.projeTipiId) params = params.set('projeTipiId', request.projeTipiId);
    if (request.includeSummary !== undefined) {
      params = params.set('includeSummary', request.includeSummary);
    }
    if (request.tamamlanan !== undefined) params = params.set('tamamlanan', request.tamamlanan);
    if (request.uretimDurumu) params = params.set('uretimDurumu', request.uretimDurumu);

    return this.api.get<AmbalajPlanlamaProjeleriSayfasiDto>(API.AMBALAJ.PROJELER, { params });
  }

  /** FB listesinden proje üretimini tamamlar (A2) veya tamamlanmayı geri alır (A3). */
  /** 409 reddinde engelleyen sandıklar sonucun issues alanında gelir. */
  projeUretimDurumu(projeId: number, tamamla: boolean, aciklama?: string): Observable<AmbalajProjeUretimDurumuApiResult> {
    return this.api.put<AmbalajProjeUretimDurumuSonucDto>(API.AMBALAJ.PROJE_URETIM_DURUMU(projeId), {
      tamamla,
      ...(aciklama?.trim() ? { aciklama: aciklama.trim() } : {}),
    });
  }

  /**
   * A7: projenin üretimdeki plan sandıklarını Planlandı'ya geri alır (Üretim W + kritik işlem W, gerekçe zorunlu).
   * 409 reddinde engelleyen sandıklar (Tamamlandi, PoGecmisi) sonucun issues alanında gelir.
   */
  projeUretiminiGeriAl(projeId: number, aciklama: string): Observable<AmbalajProjeUretimDurumuApiResult> {
    const govde: AmbalajProjeUretimiGeriAlRequest = { aciklama: aciklama.trim() };
    return this.api.post<AmbalajProjeUretimDurumuSonucDto>(API.AMBALAJ.PROJE_URETIMI_GERI_AL(projeId), govde);
  }

  /**
   * A8: tamamlanan kayıtların ölçülerini güncel sandıktan alır ve finansa yansıtır (Üretim W + kritik işlem W,
   * gerekçe zorunlu). Kayıt seçimi boşsa gövdeye yazılmaz; sunucu projedeki bütün tamamlanmış kaynaklı kayıtlara bakar.
   */
  tamamlananOlculeriGuncelle(
    projeId: number,
    gerekce: string,
    kayitIdleri: number[] = [],
  ): Observable<ApiResult<AmbalajTamamlananOlcuGuncellemeSonucDto>> {
    const govde: AmbalajTamamlananOlcuGuncelleRequest = {
      gerekce: gerekce.trim(),
      ...(kayitIdleri.length ? { kayitIdleri } : {}),
    };
    return this.api.put<AmbalajTamamlananOlcuGuncellemeSonucDto>(
      API.AMBALAJ.PROJE_TAMAMLANAN_OLCULER(projeId),
      govde,
    );
  }

  getPlan(projeId: number, kaynakProjeTipiId?: number, grup?: AmbalajGrup): Observable<ApiResult<AmbalajUretimPlanDto>> {
    return this.api.get<AmbalajUretimPlanDto>(API.AMBALAJ.PLAN(projeId, kaynakProjeTipiId, grup));
  }

  planKaydet(projeId: number, firinPartiNo: string, seciliKaynakSandikIds: number[], grup: AmbalajGrup, kaynakProjeTipiId?: number, gerekce?: string): Observable<ApiResult<AmbalajUretimPlanDto>> {
    return this.api.put<AmbalajUretimPlanDto>(API.AMBALAJ.PLAN(projeId, kaynakProjeTipiId, grup), { firinPartiNo, seciliKaynakSandikIds, grup, ...(gerekce ? { gerekce } : {}) });
  }

  ambalajKarariKaydet(sandikId: number, ambalajaDahilMi: boolean, gerekce?: string): Observable<ApiResult<AmbalajUretimPlanDto>> {
    return this.api.put<AmbalajUretimPlanDto>(API.AMBALAJ.AMBALAJ_KARARI(sandikId), { ambalajaDahilMi, ...(gerekce ? { gerekce } : {}) });
  }

  kalemEkle(projeId: number, request: AmbalajKalemKaydetRequest): Observable<ApiResult<AmbalajUretimKalemDto>> {
    return this.api.post<AmbalajUretimKalemDto>(API.AMBALAJ.KALEMLER(projeId), request);
  }

  kalemGuncelle(kalemId: number, request: AmbalajKalemKaydetRequest): Observable<ApiResult<AmbalajUretimKalemDto>> {
    return this.api.put<AmbalajUretimKalemDto>(API.AMBALAJ.KALEM(kalemId), request);
  }

  kalemSil(kalemId: number, gerekce?: string): Observable<ApiResult<void>> {
    return this.api.delete<void>(`${API.AMBALAJ.KALEM(kalemId)}?gerekce=${encodeURIComponent(gerekce ?? '')}`);
  }

  getBagimsizSandiklar(request: AmbalajBagimsizSandikListelemeRequest = {
    pageNumber: 1,
    pageSize: 25,
  }): Observable<ApiResult<AmbalajBagimsizSandiklarSayfasiDto>> {
    let params = new HttpParams()
      .set('pageNumber', request.pageNumber)
      .set('pageSize', request.pageSize);
    if (request.arama?.trim()) params = params.set('arama', request.arama.trim());
    if (request.tur) params = params.set('tur', request.tur);
    if (request.finansDurumu) params = params.set('finansDurumu', request.finansDurumu);
    if (request.includeSummary !== undefined) {
      params = params.set('includeSummary', request.includeSummary);
    }

    return this.api.get<AmbalajBagimsizSandiklarSayfasiDto>(
      API.AMBALAJ.BAGIMSIZ_SANDIKLAR(),
      { params },
    );
  }

  bagimsizSandikEkle(request: AmbalajOzelSandikKaydetRequest): Observable<ApiResult<AmbalajBagimsizSandikDto>> {
    return this.api.post<AmbalajBagimsizSandikDto>(API.AMBALAJ.BAGIMSIZ_SANDIKLAR(), request);
  }

  bagimsizSandikGuncelle(sandikId: number, request: AmbalajOzelSandikKaydetRequest): Observable<ApiResult<AmbalajBagimsizSandikDto>> {
    return this.api.put<AmbalajBagimsizSandikDto>(API.AMBALAJ.BAGIMSIZ_SANDIK(sandikId), request);
  }

  bagimsizSandikSil(sandikId: number, gerekce?: string): Observable<ApiResult<void>> {
    return this.api.delete<void>(`${API.AMBALAJ.BAGIMSIZ_SANDIK(sandikId)}?gerekce=${encodeURIComponent(gerekce ?? '')}`);
  }

  getIlaveSandikAdaylari(projeId: number, mevcutKayitId?: number | null): Observable<ApiResult<AmbalajIlaveSandikAdayDto[]>> {
    return this.api.get<AmbalajIlaveSandikAdayDto[]>(API.AMBALAJ.ILAVE_SANDIK_ADAYLARI(projeId, mevcutKayitId));
  }

  getProjeSandikSecenekleri(projeId: number): Observable<ApiResult<AmbalajSandikSecenegiDto[]>> {
    return this.api.get<AmbalajSandikSecenegiDto[]>(API.AMBALAJ.SANDIK_SECENEKLERI(projeId));
  }

  getIcSandikSablonlari(): Observable<ApiResult<AmbalajIcSandikSablonDto[]>> {
    return this.api.get<AmbalajIcSandikSablonDto[]>(API.AMBALAJ.IC_SANDIK_SABLONLARI);
  }

  icSandikSablonuEkle(request: AmbalajIcSandikSablonKaydetRequest): Observable<ApiResult<AmbalajIcSandikSablonDto>> {
    return this.api.post<AmbalajIcSandikSablonDto>(API.AMBALAJ.IC_SANDIK_SABLONLARI, request);
  }

  /** Tipi günceller; mevcut sandık kayıtları değişmez (değerler kayda kopyalanmıştı). */
  icSandikSablonuGuncelle(
    sablonId: number,
    request: AmbalajIcSandikSablonKaydetRequest,
  ): Observable<ApiResult<AmbalajIcSandikSablonDto>> {
    return this.api.put<AmbalajIcSandikSablonDto>(API.AMBALAJ.IC_SANDIK_SABLONU(sablonId), request);
  }

  /** Pasif tip yeni kayda/seçime atanamaz; kaydın zaten bağlı olduğu pasif tip korunur. */
  icSandikSablonuDurumu(
    sablonId: number,
    aktif: boolean,
  ): Observable<ApiResult<AmbalajIcSandikSablonDto>> {
    return this.api.put<AmbalajIcSandikSablonDto>(API.AMBALAJ.IC_SANDIK_SABLONU_DURUM(sablonId), {
      aktif,
    });
  }

  icSandikSablonuSil(sablonId: number): Observable<ApiResult<void>> {
    return this.api.delete<void>(API.AMBALAJ.IC_SANDIK_SABLONU(sablonId));
  }

  getTalepEdenKullanicilar(): Observable<ApiResult<AmbalajKullaniciSecenegiDto[]>> {
    return this.api.get<AmbalajKullaniciSecenegiDto[]>(API.AMBALAJ.TALEP_EDEN_KULLANICILAR);
  }

  uretimFormuIndir(projeId: number, tur?: number | null): Observable<Blob> {
    return this.api.downloadFile(API.PDF.AMBALAJ_URETIM(projeId, tur));
  }

  ozelSandikRaporuIndir(tur: OzelSandikTur): Observable<Blob> {
    return this.api.downloadFile(API.PDF.OZEL_SANDIK(tur));
  }

  ozelSandikUretimFormuIndir(tur: OzelSandikTur, projeId: number): Observable<Blob> {
    return this.api.downloadFile(API.PDF.OZEL_SANDIK_URETIM_FORMU(tur, projeId));
  }
}
