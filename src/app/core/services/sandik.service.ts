import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from './base-api.service';
import { API } from '../constants/api-endpoints';
import { SandikUrunleriTopluTasiDto } from '../../shared/models/sandik-toplu-tasima.model';
import {
  ApiResult, SandikDto, SandikDetayDto, SandikEkleDto, ManuelUrunEkleDto,
  UrunGuncelleDto, UrunTasiDto, SandikOzellikGuncelleDto, SandikIcerikBilgisiGuncelleDto,
  CekiSatiriAnaVeriGuncelleDto, CekiSatirlariSilDto, CekiSatirlariSilResultDto,
  EksikUrunForSandikDto, SandikDuzeltmeDurumuDto, SandikDurumOlayi, SandikKaliteOnaySonucDto,
  SandikMalzemeListesiDto, SandikMalzemeleriKaydetDto, SandikKaliteOnayGecmisiDto,
  SandikKaliteKontrolDto, SandikKaliteMaddesiIsaretleDto, KaliteMaddeTanimiDto, KaliteMaddeTanimiKaydetDto
} from '../../shared/models/index';

/**
 * SandikController (13 endpoint):
 *  GET  /api/sandik/proje/{projeId}
 *  GET  /api/sandik/{sandikId}/icerik
 *  PUT  /api/sandik/urun-guncelle
 *  PUT  /api/sandik/degistir
 *  POST /api/sandik/manuel-ekle
 *  POST /api/sandik/iptal
 *  POST /api/sandik/stoktan-karsila
 *  POST /api/sandik/fbden-karsila
 *  POST /api/sandik/ekle
 *  PUT  /api/sandik/teslim-al
 *  POST /api/sandik/toplu-teslim-al
 *  GET  /api/sandik/eksik-urunler/{projeId}
 */
@Injectable({ providedIn: 'root' })
export class SandikService {
  private api = inject(BaseApiService);

  // ===== Sorgular =====

  getSandiklar(projeId: number): Observable<ApiResult<SandikDto[]>> {
    return this.api.get<SandikDto[]>(API.SANDIK.BY_PROJE(projeId));
  }

  getSandikIcerik(sandikId: number): Observable<ApiResult<SandikDetayDto>> {
    return this.api.get<SandikDetayDto>(API.SANDIK.ICERIK(sandikId));
  }

  // ===== Ürün / Sandık İşlemleri =====

  urunGuncelle(dto: UrunGuncelleDto): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.SANDIK.URUN_GUNCELLE, dto);
  }

  cekiSatiriAnaVeriGuncelle(dto: CekiSatiriAnaVeriGuncelleDto): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.SANDIK.CEKI_SATIRI_GUNCELLE, dto);
  }

  cekiSatirlariSil(cekiSatiriIds: number[]): Observable<ApiResult<CekiSatirlariSilResultDto>> {
    const dto: CekiSatirlariSilDto = { cekiSatiriIds };
    return this.api.post<CekiSatirlariSilResultDto>(API.SANDIK.CEKI_SATIRLARI_SIL, dto);
  }

  ozellikGuncelle(dto: SandikOzellikGuncelleDto): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.SANDIK.OZELLIK_GUNCELLE, dto);
  }

  /** Ürün satırının kalıcı ürün bilgisini (seri no, SKT, lot) kaydeder. */
  icerikBilgisiGuncelle(dto: SandikIcerikBilgisiGuncelleDto): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.SANDIK.ICERIK_BILGISI_GUNCELLE, dto);
  }

  // ===== Ekleme =====

  sandikEkle(dto: SandikEkleDto): Observable<ApiResult<unknown>> {
    return this.api.post<unknown>(API.SANDIK.EKLE, dto);
  }

  manuelUrunEkle(dto: ManuelUrunEkleDto): Observable<ApiResult<unknown>> {
    return this.api.post<unknown>(API.SANDIK.MANUEL_EKLE, dto);
  }

  // ===== Kapatma, Sevk ve Taşıma =====

  kapat(sandikId: number, forceClose: boolean = false): Observable<any> {
    return this.api.post<any>(API.SANDIK.KAPAT, { sandikId, forceClose });
  }

  topluKapat(sandikIds: number[], forceClose: boolean = false): Observable<any> {
    return this.api.post<any>(API.SANDIK.TOPLU_KAPAT, { sandikIds, forceClose });
  }

  sandikKilidiAc(
    projeId: number,
    sandikId: number,
    kilitAcmaTipiId: number,
    aciklama?: string,
    projeNo?: string,
    sandikNo?: string
  ): Observable<ApiResult<unknown>> {
    return this.api.post<unknown>(API.SANDIK.KILIDI_AC, {
      projeId,
      sandikId,
      kilitAcmaTipiId,
      projeNo: projeNo?.trim() || null,
      sandikNo: sandikNo?.trim() || null,
      aciklama: aciklama?.trim() || null
    });
  }

  sandikSevkiyatDuzeltmeTamamla(projeId: number, sandikId: number): Observable<ApiResult<unknown>> {
    return this.api.post<unknown>(API.SANDIK.SEVKIYAT_DUZELTME_TAMAMLA, { projeId, sandikId });
  }

  /** Projede sevk sonrası düzeltmeye açık bütün sandıkların düzeltmesini tek işlemde tamamlar; tamamlanan sandık sayısını döner. */
  sevkiyatDuzeltmeTopluTamamla(projeId: number): Observable<ApiResult<number>> {
    return this.api.post<number>(API.SANDIK.SEVKIYAT_DUZELTME_TOPLU_TAMAMLA, { projeId });
  }

  /** Sevk sonrası düzeltme durumu: gerekçe, açılıştan bu yana değişiklikler ve geçmiş. */
  sevkSonrasiDuzeltmeDurumu(sandikId: number): Observable<ApiResult<SandikDuzeltmeDurumuDto>> {
    return this.api.get<SandikDuzeltmeDurumuDto>(API.SANDIK.SEVK_SONRASI_DUZELTME(sandikId));
  }

  /** Sandığın açılış/kapanış zaman çizelgesi (en yeniden eskiye). */
  durumGecmisi(sandikId: number): Observable<ApiResult<SandikDurumOlayi[]>> {
    return this.api.get<SandikDurumOlayi[]>(API.SANDIK.DURUM_GECMISI(sandikId));
  }

  // ===== Kalite Onayı (sandik-kalite-onayi W) =====

  /**
   * Kapalı sandığa kalite onayı verir; eksik aktif kontrol maddelerini de işaretler. Geçerli onayı varsa sunucu atlar
   * (zatenOnayliSayisi).
   */
  kaliteOnayla(sandikId: number): Observable<ApiResult<SandikKaliteOnaySonucDto>> {
    return this.api.post<SandikKaliteOnaySonucDto>(API.SANDIK.KALITE_ONAYLA, { sandikId });
  }

  /** Ya hep ya hiç: kapalı olmayan sandık varsa sunucu 400 döner ve hiçbirini onaylamaz. */
  topluKaliteOnayla(
    projeId: number,
    sandikIds: number[]
  ): Observable<ApiResult<SandikKaliteOnaySonucDto>> {
    return this.api.post<SandikKaliteOnaySonucDto>(API.SANDIK.TOPLU_KALITE_ONAYLA, { projeId, sandikIds });
  }

  /**
   * Sandığın kalite onay geçmişi (salt okunur): kim onayladı, ne zaman; kim, ne zaman, hangi türle ve hangi gerekçeyle
   * kaldırdı. Sunucu yalnız sandığın proje tipinin 3K/sandık görme iznini ister (kalite W gerekmez).
   */
  kaliteOnayGecmisi(sandikId: number): Observable<ApiResult<SandikKaliteOnayGecmisiDto>> {
    return this.api.get<SandikKaliteOnayGecmisiDto>(API.SANDIK.KALITE_ONAY_GECMISI(sandikId));
  }

  /** Sandığın kalite kontrol maddeleri ve onay hâli (salt okunur; 3K/sandık görme izni yeter). */
  kaliteKontrol(sandikId: number): Observable<ApiResult<SandikKaliteKontrolDto>> {
    return this.api.get<SandikKaliteKontrolDto>(API.SANDIK.KALITE_KONTROL(sandikId));
  }

  /**
   * Tek kontrol maddesine sonuç verir (`sonuc` 1 Uygun / 2 Uygun değil + `uygunsuzlukAciklamasi`) ya da sonucu kaldırır
   * (`sonuc` null) (sandik-kalite-onayi W); yanıt güncel hâldir. Listeyi tamamlayan Uygun kapalı olmayan sandıkta, yeni
   * sonuç sevkli sandıkta 400 alır; onaylı sandıkta kaldırma gerekçe ister, Uygun değil onayı düşürür.
   */
  kaliteMaddesiIsaretle(dto: SandikKaliteMaddesiIsaretleDto): Observable<ApiResult<SandikKaliteKontrolDto>> {
    return this.api.post<SandikKaliteKontrolDto>(API.SANDIK.KALITE_MADDESI, dto);
  }

  // ===== Kalite Kontrol Maddesi Tanımları (sandik-kalite-maddeleri; ortak liste) =====
  // Komutlar W ister ve güncel aktif listeyi döner; tanım değişikliği hiçbir sandığı değiştirmez. Eşzamanlı
  // değişiklik 409.

  /** Aktif madde tanımları, sıra sırasıyla (sandik-kalite-maddeleri R ya da kalite onayı R). */
  kaliteMaddeTanimlari(): Observable<ApiResult<KaliteMaddeTanimiDto[]>> {
    return this.api.get<KaliteMaddeTanimiDto[]>(API.SANDIK.KALITE_MADDE_TANIMLARI);
  }

  /** Listenin sonuna madde ekler (en fazla 20 aktif madde). */
  kaliteMaddeTanimiEkle(dto: KaliteMaddeTanimiKaydetDto): Observable<ApiResult<KaliteMaddeTanimiDto[]>> {
    return this.api.post<KaliteMaddeTanimiDto[]>(API.SANDIK.KALITE_MADDE_TANIMLARI, dto);
  }

  /** Maddenin başlığını ve açıklamasını değiştirir; geçmiş işaretler eski başlığı korur. */
  kaliteMaddeTanimiGuncelle(
    id: number,
    dto: KaliteMaddeTanimiKaydetDto
  ): Observable<ApiResult<KaliteMaddeTanimiDto[]>> {
    return this.api.put<KaliteMaddeTanimiDto[]>(API.SANDIK.KALITE_MADDE_TANIMI(id), dto);
  }

  /** Maddeyi listeden kaldırır (pasifleştirir; geçmiş işaretler kalır). Son aktif madde kaldırılamaz. */
  kaliteMaddeTanimiKaldir(id: number): Observable<ApiResult<KaliteMaddeTanimiDto[]>> {
    return this.api.delete<KaliteMaddeTanimiDto[]>(API.SANDIK.KALITE_MADDE_TANIMI(id));
  }

  /** Aktif listenin yeni sırası: bütün aktif tanım kimlikleri tam bir kez, istenen sırayla. */
  kaliteMaddeTanimlariSirala(tanimIdleri: number[]): Observable<ApiResult<KaliteMaddeTanimiDto[]>> {
    return this.api.put<KaliteMaddeTanimiDto[]>(API.SANDIK.KALITE_MADDE_TANIMLARI_SIRA, { tanimIdleri });
  }

  // ===== Malzeme Kullanımı (sandik-malzeme-kullanimi; C-19) =====

  /** Sandığın malzeme listesi (R): satırlar, düzenlenebilirlik ve nedeni, kaydetmede gönderilecek sürüm. */
  getMalzemeler(sandikId: number): Observable<ApiResult<SandikMalzemeListesiDto>> {
    return this.api.get<SandikMalzemeListesiDto>(API.SANDIK.MALZEMELER(sandikId));
  }

  /**
   * Bütün malzeme listesini kaydeder (W); yanıt güncel listedir. Sevkli ya da kalite onaylı sandıkta 400, ekranda
   * görülen sürüm eskiyse 409 döner.
   */
  malzemeleriKaydet(
    sandikId: number,
    dto: SandikMalzemeleriKaydetDto
  ): Observable<ApiResult<SandikMalzemeListesiDto>> {
    return this.api.put<SandikMalzemeListesiDto>(API.SANDIK.MALZEMELER(sandikId), dto);
  }

  /** Daha önce girilmiş malzeme adları (W; en sık kullanılan önce, en fazla 20); yazım birliği için öneri. */
  malzemeAdlari(arama: string | null): Observable<ApiResult<string[]>> {
    return this.api.get<string[]>(API.SANDIK.MALZEME_ADLARI, arama ? { params: { arama } } : undefined);
  }

  lokasyonGuncelle(sandikIds: number[], depoLokasyonId: number): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.SANDIK.LOKASYON_GUNCELLE, { sandikIds, depoLokasyonId });
  }

  urunTasi(dto: UrunTasiDto): Observable<ApiResult<unknown>> {
    return this.api.post<unknown>(API.SANDIK.URUN_TASI, dto);
  }

  urunleriTopluTasi(dto: SandikUrunleriTopluTasiDto): Observable<ApiResult<unknown>> {
    return this.api.post<unknown>(API.SANDIK.URUNLERI_TOPLU_TASI, dto);
  }

  // ===== Silme =====

  manuelUrunSil(projeId: number, cekiSatiriId?: number, sandikIcerikId?: number): Observable<ApiResult<unknown>> {
    let url = `${API.SANDIK.MANUEL_URUN_SIL}?projeId=${projeId}`;
    if (cekiSatiriId) url += `&cekiSatiriId=${cekiSatiriId}`;
    if (sandikIcerikId) url += `&sandikIcerikId=${sandikIcerikId}`;
    return this.api.delete<unknown>(url);
  }

  sandikSil(sandikId: number, projeId: number): Observable<ApiResult<unknown>> {
    return this.api.delete<unknown>(`${API.SANDIK.SIL}?sandikId=${sandikId}&projeId=${projeId}`);
  }

  getEksikUrunlerByProje(projeId: number): Observable<ApiResult<EksikUrunForSandikDto[]>> {
    return this.api.get<EksikUrunForSandikDto[]>(API.SANDIK.EKSIK_URUNLER_BY_PROJE(projeId));
  }
}
