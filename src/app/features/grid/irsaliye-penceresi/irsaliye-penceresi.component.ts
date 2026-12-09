import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, finalize } from 'rxjs';
import { projeTipiBaglami } from '../../../core/constants/proje-tipi';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { dosyaAdiBasliktan, dosyayiKaydet } from '../../../core/services/dosya-kaydet';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  AracSoforSecimi,
  AracSoforSeciciComponent,
  secenekSuz,
} from '../../../shared/components/arac-sofor-secici/arac-sofor-secici.component';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import {
  ApiResult,
  GridEklenebilirSefer,
  GridIrsaliyeEngeli,
  GridSeferDetayi,
  GridSeferSecenekleri,
  onayaAlindi,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { tcMaskele } from '../../../shared/utils/tc-kimlik-no';
import {
  IRSALIYE_SINIRI,
  IrsaliyeGovdesi,
  IrsaliyeSepeti,
  birimToplamiMetni,
  irsaliyeEngelleri,
  irsaliyeGovdesi,
  irsaliyeKayitAlanlari,
  irsaliyeOzeti,
  sepetSayisi,
} from '../ortak/irsaliye-sepeti';
import {
  IrsaliyeKalemSatiri,
  IrsaliyeKayitSatiri,
  irsaliyeKalemSatirlari,
  irsaliyeKayitSatirlari,
} from '../ortak/irsaliye-satirlari';

/** Pencerenin işi: yeni irsaliye (= sefer) ya da yola çıkmış seferin irsaliyesine ek. */
export type IrsaliyeKipi = 'yeni' | 'ek';

/**
 * Tekrar anahtarı sağlayıcısı (Grid Sahası ekranı tutar): aynı iş (kip + kalemler + kayıtlar) için aynı anahtarı,
 * iş değişince yeni anahtarı verir. Araç, şoför, açıklama ve hedef sefer parmak izine girmez.
 */
export type IrsaliyeAnahtarSaglayici = (kip: IrsaliyeKipi, govde: IrsaliyeGovdesi) => string;

/** Pencereden indirilen dosya (aynı anda tek indirme). */
type IrsaliyeDosyasi = 'excel' | 'excel-ek' | 'pdf';

/** Ekranda gösterilen engel: satır/kayıt kimliği ve sepetteki karşılığı. */
export interface EngelSatiri {
  readonly anahtar: string;
  readonly baslik: string;
  readonly mesaj: string;
}

/** Yanıtı alınamayan istek (ağ hatası ya da 5xx): sunucuda uygulanmış olabilir. */
function sonucBilinmiyor(r: ApiResult<unknown>): boolean {
  return !r.isSuccess && r.statusCode !== undefined && (r.statusCode === 0 || r.statusCode >= 500);
}

/**
 * Grid Sahası'nın "İrsaliye oluştur" ve "Mevcut irsaliyeye ekle" penceresi. Sepet üst ekranındır ve canlıdır: liste
 * yenilenince (engel ya da sonucu bilinmeyen istekten sonra) tazelenen sepet gönderilir. Kalem özeti proje proje, toplam
 * miktar birim bazındadır.
 *
 * "İrsaliyedeki ürünler" bölümü (iki kipte de) irsaliyeye girecek her kalemi ve irsaliyesiz kaydı gönderilecek adet
 * kutusuyla gösterir (parçalı sevk): varsayılan tamamıdır, azı yazılırsa kalan Grid'de bekler. Adet pencerede tutulmaz;
 * değişiklik `miktarDegisti`/`kayitMiktarDegisti` ile üst ekranın sepetine yazılır (Seçilenler çekmecesiyle aynı sepet,
 * aynı doğrulama). Satır hatası varken gövde kurulmaz ve gönder kapalıdır. İstek sürerken ya da üst ekran listeyi
 * tazelerken kutular salt okunurdur.
 *
 * - Yeni: araç ve şoför (`GET api/grid-seferleri/secenekler`, aramalı seçim), açıklama; `POST api/grid-seferleri/irsaliye`.
 *   Pencerenin kendisi onay adımıdır (ayrı onay yok); "oluşturulduktan sonra geri alınamaz" notu gösterilir.
 * - Ek: çıkışı son 30 gün içindeki Yolda seferler (`GET api/grid-seferleri/eklenebilir`); gönderimden önce "geri
 *   alınamaz, Rev. N+1" onayı; `POST api/grid-seferleri/{id}/irsaliyeye-ekle` (sürümle).
 *
 * Tekrar anahtarı üst ekranın `anahtarSaglayici`sından gelir: pencere kapatılıp açılsa da aynı iş aynı anahtarla gider
 * (yanıt kaybolduysa sunucu ikinci irsaliyeyi açmaz). Sonuçlar:
 * - 202 (onaya alındı): bilgi, pencere kapanır; başarı, yenileme ve indirme yok.
 * - Başarı: irsaliye no, Excel (tümü; ekte ayrıca "bu ekin Excel'i"; yetkisiz tipte kalem varsa "tümü" kapalı), PDF
 *   (grid-sefer-irsaliye R varsa), sefer detayı; odak "Kapat"a.
 * - 400/409 + `issues`: satır/kayıt bazında engel listesi, üst ekran sepeti işaretler ve listeyi yeniler.
 * - 403: olmayan/silinmiş satır ya da kayıt da 403 döner; üst ekran sepeti sunucuya karşı denetler.
 * - Ağ hatası / 5xx: sonucu bilinmez; belirgin uyarı, üst ekran listeyi yeniler.
 * Üst ekran listeyi yenileyip sepeti tazeleyene kadar (`kilitli`) gönder kapalıdır.
 */
@Component({
  selector: 'app-irsaliye-penceresi',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NgTemplateOutlet, RouterLink, TranslatePipe, TanimPenceresiDirective, AracSoforSeciciComponent],
  templateUrl: './irsaliye-penceresi.component.html',
  styleUrls: ['./irsaliye-penceresi.component.scss', '../ortak/irsaliye-miktar.scss'],
})
export class IrsaliyePenceresiComponent implements OnInit, AfterViewInit {
  private readonly api = inject(GridSeferService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.GRID_NAKLIYE;

  readonly kip = input.required<IrsaliyeKipi>();
  readonly sepet = input.required<IrsaliyeSepeti>();
  readonly anahtarSaglayici = input.required<IrsaliyeAnahtarSaglayici>();
  /** Üst ekran listeyi yenileyip sepeti tazeleyene kadar gönderim kapalıdır. */
  readonly kilitli = input(false);
  /** Son gönderimin satır engelleri (`s<cekiSatiriId>` / `k<kayitId>` → mesaj; çekmeceyle aynı harita). */
  readonly satirEngelleri = input<ReadonlyMap<string, string>>(new Map());
  /** Bölümde kalemin gönderilecek adedi değişti (üst ekran sepete yazar). */
  readonly miktarDegisti = output<{ cekiSatiriId: number; metin: string }>();
  /** Bölümde irsaliyesiz kayıttan gönderilecek miktar değişti (üst ekran sepete yazar). */
  readonly kayitMiktarDegisti = output<{ kayitId: number; metin: string }>();
  /** İrsaliye oluştu ya da ek yapıldı (202 değil): üst ekran sepeti boşaltır ve listeyi yeniler. */
  readonly tamamlandi = output<GridSeferDetayi>();
  /** 400/409 satır/kayıt bazında engel: üst ekran sepette işaretler ve listeyi yeniler. */
  readonly engellendi = output<GridIrsaliyeEngeli[]>();
  /** Engelsiz 409 (eşzamanlılık, aynı anahtar + farklı gövde): üst ekran listeyi yeniler. */
  readonly cakisma = output<void>();
  /** 403: yetki ya da olmayan/silinmiş satır/kayıt; üst ekran sepeti denetler. */
  readonly yasaklandi = output<void>();
  /** Ağ hatası / 5xx: istek sunucuda uygulanmış olabilir; üst ekran listeyi yeniler. */
  readonly sonucuBilinmiyor = output<void>();
  readonly kapandi = output<void>();

  readonly SINIR = IRSALIYE_SINIRI;

  // ----- Yeni irsaliye -----
  readonly secenekler = signal<GridSeferSecenekleri | null>(null);
  readonly secenekHatasi = signal<string | null>(null);
  readonly arac = signal<AracSoforSecimi | null>(null);
  readonly sofor = signal<AracSoforSecimi | null>(null);
  readonly aciklama = signal('');

  // ----- Mevcut irsaliyeye ek -----
  /** null: henüz gelmedi. */
  readonly eklenebilir = signal<GridEklenebilirSefer[] | null>(null);
  readonly eklenebilirHatasi = signal<string | null>(null);
  readonly seferArama = signal('');
  readonly seciliSeferId = signal<number | null>(null);

  readonly denendi = signal(false);
  readonly gonderiliyor = signal(false);
  readonly hata = signal<string | null>(null);
  readonly engeller = signal<EngelSatiri[]>([]);
  /** Son isteğin yanıtı alınamadı (sonucu bilinmiyor). */
  readonly bilinmiyor = signal(false);
  /** Başarı görünümü: oluşturulan ya da eklenen seferin detayı. */
  readonly sonuc = signal<GridSeferDetayi | null>(null);
  readonly indiriliyor = signal<IrsaliyeDosyasi | null>(null);

  readonly govde = computed(() => irsaliyeGovdesi(this.sepet(), this.translation.currentLang()));

  readonly ozet = computed(() => {
    const dil = this.translation.currentLang();
    const ozet = irsaliyeOzeti(this.sepet(), dil);
    return {
      kalemSayisi: ozet.kalemSayisi,
      eksikMiktar: ozet.eksikMiktar,
      genel: birimToplamiMetni(ozet.genel, dil),
      projeler: ozet.projeler.map((p) => ({
        projeNo: p.projeNo,
        tipAdi: projeTipiBaglami(p.projeTipiId).ad,
        kalemSayisi: p.kalemSayisi,
        toplam: birimToplamiMetni(p.toplamlar, dil),
      })),
    };
  });

  private readonly cevir = (anahtar: string) => this.translation.translate(anahtar);

  /** "İrsaliyedeki ürünler": Seçilenler çekmecesiyle aynı satır modeli ve doğrulama. */
  readonly kalemSatirlari = computed<IrsaliyeKalemSatiri[]>(() =>
    irsaliyeKalemSatirlari(this.sepet(), this.satirEngelleri(), this.translation.currentLang(), this.cevir));
  readonly kayitSatirlari = computed<IrsaliyeKayitSatiri[]>(() =>
    irsaliyeKayitSatirlari(this.sepet(), this.satirEngelleri(), this.translation.currentLang(), this.cevir));
  /** Bölümdeki satır sayısı (ürün satırı + listeden eklenen kayıt). */
  readonly urunSayisi = computed(() => sepetSayisi(this.sepet()));
  /** İstek sürerken ya da üst ekran listeyi tazelerken adetler değiştirilemez. */
  readonly miktarKilitli = computed(() => this.gonderiliyor() || this.kilitli());

  readonly seferSatirlari = computed(() =>
    secenekSuz(this.eklenebilir() ?? [], this.seferArama(), (s) => `${s.seferNo} ${s.irsaliyeNo} ${s.aracPlaka} ${s.soforAdSoyad}`));
  readonly seciliSefer = computed(() => (this.eklenebilir() ?? []).find((s) => s.id === this.seciliSeferId()) ?? null);

  readonly hatalar = computed(() => {
    if (!this.denendi()) return {} as Record<string, string>;
    const h: Record<string, string> = {};
    if (this.kip() === 'yeni') {
      if (!this.arac()) h['arac'] = 'GRID_SEFER.HATA_ARAC_ZORUNLU';
      if (!this.sofor()) h['sofor'] = 'GRID_SEFER.HATA_SOFOR_ZORUNLU';
      if (this.aciklama().trim().length > IRSALIYE_SINIRI.aciklama) h['aciklama'] = 'GRID_SEFER.HATA_COK_UZUN';
    } else if (!this.seciliSefer()) {
      h['sefer'] = 'GRID_SAHA.IRS_HATA_SEFER_ZORUNLU';
    }
    return h;
  });

  /** Gönder kapalı: istek sürüyor, sepet gönderilemez ya da üst ekran listeyi tazeliyor. */
  readonly gonderKapali = computed(() => this.gonderiliyor() || !this.govde() || this.kilitli());

  /** Ekin Excel'i: eklenen revizyon sunucunun ek kalemli revizyonları arasındaysa. */
  readonly buEkVar = computed(() => {
    const d = this.sonuc();
    return !!d && d.irsaliyeRevizyonNo > 0 && d.ekRevizyonlari.includes(d.irsaliyeRevizyonNo);
  });
  /** Yetkisi olmayan proje tiplerinde kalem varsa "tüm kalemler" Excel'i sunulmaz. */
  readonly tumKalemlerKapali = computed(() => (this.sonuc()?.gizliKalemSayisi ?? 0) > 0);

  /** Başarı görünümündeki "Rev. N" (N > 0). */
  readonly sonucRevizyonu = computed(() =>
    this.translation.translate('GRID_SEFER.REVIZYON').replace('{n}', String(this.sonuc()?.irsaliyeRevizyonNo ?? 0)));

  /** Excel (kalem listesi, TC yok) grid-seferleri R; PDF grid-sefer-irsaliye R; sefer detayı rotası grid-seferleri R. */
  readonly excelIndirilebilir = computed(() => this.permissions.hasAccess(this.izin.GRID_SEFERLERI));
  readonly pdfIndirilebilir = computed(() => this.permissions.hasAccess(this.izin.GRID_SEFER_IRSALIYE));

  private readonly secici = viewChild(AracSoforSeciciComponent);
  private readonly ilkAlan = viewChild<ElementRef<HTMLElement>>('ilkAlan');
  private readonly kapatDugmesi = viewChild<ElementRef<HTMLElement>>('kapatDugmesi');

  constructor() {
    // Başarı görünümü açılınca odak "Kapat"a verilir (DOM yan etkisi).
    effect(() => this.kapatDugmesi()?.nativeElement.focus());
  }

  ngOnInit(): void {
    if (this.kip() === 'yeni') this.secenekleriYukle();
    else this.eklenebilirYukle();
  }

  ngAfterViewInit(): void {
    if (this.secici()) this.secici()!.odakla();
    else this.ilkAlan()?.nativeElement.focus();
  }

  /** X, Vazgeç, arka plan ve Esc; gönderim sürerken kapanmaz. */
  kapat(): void {
    if (!this.gonderiliyor()) this.kapandi.emit();
  }

  seferSec(id: number): void {
    this.seciliSeferId.set(id);
  }

  /** Arama seçili seferi gizlerse seçim temizlenir (görünmeyen sefere ek yapılmaz). */
  seferAramaYaz(metin: string): void {
    this.seferArama.set(metin);
    const secili = this.seciliSeferId();
    if (secili !== null && !this.seferSatirlari().some((s) => s.id === secili)) this.seciliSeferId.set(null);
  }

  miktarYaz(cekiSatiriId: number, metin: string): void {
    if (!this.miktarKilitli()) this.miktarDegisti.emit({ cekiSatiriId, metin });
  }

  kayitMiktarYaz(kayitId: number, metin: string): void {
    if (!this.miktarKilitli()) this.kayitMiktarDegisti.emit({ kayitId, metin });
  }

  async gonder(): Promise<void> {
    if (this.gonderKapali() || this.sonuc()) return;
    this.denendi.set(true);
    const govde = this.govde();
    if (!govde || Object.keys(this.hatalar()).length) return;
    if (this.kip() === 'yeni') {
      const arac = this.arac()!;
      const sofor = this.sofor()!;
      this.istekGonder(this.api.irsaliyeOlustur({
        islemAnahtari: this.anahtarSaglayici()('yeni', govde),
        aracId: arac.id,
        soforId: sofor.id,
        aciklama: this.aciklama().trim() || null,
        kalemler: govde.kalemler,
        ...irsaliyeKayitAlanlari(govde),
      }));
      return;
    }
    const sefer = this.seciliSefer()!;
    this.gonderiliyor.set(true);
    const onay = await this.confirm.ask({
      title: this.translation.translate('GRID_SAHA.IRS_EK_ONAY_BASLIK'),
      message: this.translation
        .translate('GRID_SAHA.IRS_EK_ONAY')
        .replace('{n}', String(this.ozet().kalemSayisi))
        .replace('{irsaliye}', `<strong>${duzMetin(sefer.irsaliyeNo)}</strong>`)
        .replace('{rev}', String(sefer.irsaliyeRevizyonNo + 1)),
      confirmText: this.translation.translate('GRID_SAHA.IRS_EK_ONAY_EVET'),
      cancelText: this.translation.translate('GRID_SEFER.VAZGEC'),
      type: 'warning',
    });
    this.gonderiliyor.set(false);
    if (!onay || this.kilitli()) return;
    this.istekGonder(
      this.api.irsaliyeyeEkle(sefer.id, {
        islemAnahtari: this.anahtarSaglayici()('ek', govde),
        kalemler: govde.kalemler,
        ...irsaliyeKayitAlanlari(govde),
        version: sefer.version,
      }),
    );
  }

  /** Başarı görünümü: tüm kalemlerin Excel'i (revizyon yok) ya da bu ekin Excel'i (revizyon = yeni revizyon). */
  excelIndir(yalnizBuEk: boolean): void {
    const d = this.sonuc();
    if (!d || !this.excelIndirilebilir() || this.indiriliyor()) return;
    const rev = yalnizBuEk && this.buEkVar() ? d.irsaliyeRevizyonNo : null;
    if (rev === null && this.tumKalemlerKapali()) return;
    const ad = `Irsaliye_Kalemleri_${d.irsaliyeNo ?? d.seferNo}${rev ? `_Rev${rev}` : ''}.xlsx`;
    this.indir(rev ? 'excel-ek' : 'excel', this.api.irsaliyeExcel(d.id, rev), ad, 'GRID_SEFER.EXCEL_HATA');
  }

  pdfIndir(): void {
    const d = this.sonuc();
    if (!d || !this.pdfIndirilebilir() || this.indiriliyor()) return;
    this.indir('pdf', this.api.irsaliye(d.id), `Irsaliye_${d.irsaliyeNo ?? d.seferNo}.pdf`, 'GRID_SEFER.IRSALIYE_HATA');
  }

  private istekGonder(istek: Observable<ApiResult<GridSeferDetayi>>): void {
    this.gonderiliyor.set(true);
    this.hata.set(null);
    this.engeller.set([]);
    this.bilinmiyor.set(false);
    istek.pipe(finalize(() => this.gonderiliyor.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      if (onayaAlindi(r)) {
        // Onaya alındı, uygulanmadı: başarı görünümü, liste yenileme ve indirme yok.
        this.toast.info(this.translation.translate('GRID_SAHA.IRS_ONAYA_ALINDI'));
        this.kapandi.emit();
        return;
      }
      if (r.isSuccess && r.value) {
        this.sonuc.set(r.value);
        this.toast.success(
          this.translation.translate(this.kip() === 'yeni' ? 'GRID_SAHA.IRS_OLUSTU' : 'GRID_SAHA.IRS_EKLENDI')
            .replace('{irsaliye}', r.value.irsaliyeNo ?? r.value.seferNo),
        );
        this.tamamlandi.emit(r.value);
        return;
      }
      if (sonucBilinmiyor(r)) {
        // İstek sunucuda uygulanmış olabilir: aynı iş aynı anahtarla yeniden gönderilir, üst ekran listeyi tazeler.
        this.bilinmiyor.set(true);
        this.hata.set(r.error || null);
        this.sonucuBilinmiyor.emit();
        return;
      }
      this.hata.set(r.error || this.translation.translate(this.kip() === 'yeni' ? 'GRID_SAHA.IRS_HATA' : 'GRID_SAHA.IRS_EK_HATA'));
      const engeller = irsaliyeEngelleri(r);
      if (engeller.length) {
        this.engeller.set(engeller.map((e) => this.engelSatiri(e)));
        this.engellendi.emit(engeller);
        return;
      }
      if (r.statusCode === 403) {
        this.yasaklandi.emit();
        return;
      }
      if (r.statusCode === 409) {
        this.cakisma.emit();
        // Ek: seferin sürümü ya da durumu değişmiş olabilir; seçenekler sunucudan tazelenir.
        if (this.kip() === 'ek') this.eklenebilirYukle();
      }
    });
  }

  /** Engelin sepetteki karşılığı: "PA-519 · Sandık 4 · Sıra 2 · BRK-1" ya da kayıt için aynı bilgiler. */
  private engelSatiri(engel: GridIrsaliyeEngeli): EngelSatiri {
    const sepet = this.sepet();
    const kalem = (engel.cekiSatiriId != null ? sepet.kalemler.find((k) => k.cekiSatiriId === engel.cekiSatiriId) : undefined)
      ?? sepet.kalemler.find((k) => engel.kayitId != null && k.irsaliyesizKayitIdler.includes(engel.kayitId));
    const kayit = engel.kayitId != null ? sepet.kayitlar.find((k) => k.kayitId === engel.kayitId) : undefined;
    const sandik = this.translation.translate('GRID_SAHA.COL_CRATE');
    let baslik: string;
    if (kalem) baslik = [kalem.projeNo, `${sandik} ${kalem.sandikNo || '—'}`, kalem.barkodNo, kalem.urun].filter(Boolean).join(' · ');
    else if (kayit) baslik = [kayit.projeNo, `${sandik} ${kayit.sandikNo || '—'}`, kayit.barkodNo, kayit.urun].filter(Boolean).join(' · ');
    else baslik = engel.cekiSatiriId != null ? `#${engel.cekiSatiriId}` : `#${engel.kayitId}`;
    return {
      anahtar: engel.cekiSatiriId != null ? `s${engel.cekiSatiriId}` : `k${engel.kayitId}`,
      baslik,
      mesaj: engel.mesaj,
    };
  }

  private secenekleriYukle(): void {
    this.api.secenekler().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      if (r.isSuccess && r.value) {
        this.secenekler.set(r.value);
        this.secenekHatasi.set(null);
        return;
      }
      this.secenekler.set({ araclar: [], soforler: [] });
      this.secenekHatasi.set(r.error ?? '');
    });
  }

  private eklenebilirYukle(): void {
    this.api.eklenebilirSeferler().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      if (r.isSuccess && r.value) {
        this.eklenebilir.set(r.value);
        this.eklenebilirHatasi.set(null);
        if (!r.value.some((s) => s.id === this.seciliSeferId())) this.seciliSeferId.set(null);
        return;
      }
      this.eklenebilir.set([]);
      this.eklenebilirHatasi.set(r.error ?? '');
    });
  }

  private indir(tur: IrsaliyeDosyasi, istek: Observable<HttpResponse<Blob>>, varsayilanAd: string, hataAnahtari: string): void {
    this.indiriliyor.set(tur);
    istek.pipe(finalize(() => this.indiriliyor.set(null)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (yanit) =>
        dosyayiKaydet(yanit.body ?? new Blob(), dosyaAdiBasliktan(yanit.headers.get('Content-Disposition'), varsayilanAd)),
      error: async (hata: unknown) => {
        const durum = hata instanceof HttpErrorResponse ? hata.status : 0;
        const varsayilan = this.translation.translate(durum === 429 ? 'GRID_SEFER.INDIRME_SINIRI' : hataAnahtari);
        // İrsaliye PDF'i TC içerir: sunucu metni ne olursa olsun 11 haneli diziler ekrana yazılmaz.
        this.toast.error(tcMaskele(await this.api.downloadErrorMessage(hata, varsayilan)));
      },
    });
  }
}
