import { NgTemplateOutlet } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { projeTipiBaglami } from '../../../core/constants/proje-tipi';
import { TranslationService } from '../../../core/services/translation.service';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  IRSALIYE_SINIRI,
  IrsaliyeSepeti,
  irsaliyeGovdesi,
  irsaliyeGovdesiHatasi,
  kalemEngeli,
  kalemKayitMiktari,
  kayitKalanMiktari,
  kayitMiktarMetni,
  kayitMiktariCoz,
  sepetKalanMiktari,
  sepetKalemHatasi,
  sepetKayitHatasi,
  sepetSayisi,
  sinirMetni,
  yeniSevkVar,
} from '../ortak/irsaliye-sepeti';

/**
 * İrsaliyesiz kayıttan gönderilecek miktar kutusu (ürün satırıyla gelen ya da listeden eklenen kayıt). Varsayılan kaydın
 * tamamı; azı yazılırsa gönderilmeyen kısmın sevki geri alınır ve Grid'de bekler (GN-43).
 */
export interface CekmeceKayitKutusu {
  readonly kayitId: number;
  /** Satırda birden çok kayıt varsa kutunun başlığı ("Sevk kaydı #12"); tek kayıtta null. */
  readonly etiket: string | null;
  readonly birim: string;
  readonly metin: string;
  /** "Kayıt miktarı: 5 Adet". */
  readonly tamamiMetni: string;
  /** "Gönderilmeyen 2 Adet sevkten geri alınır, Grid'de bekler": tamamından az yazıldıysa; değilse null. */
  readonly kalanMetni: string | null;
  /** Kutunun miktar hatası (çeviri anahtarı) ya da null. */
  readonly hata: string | null;
}

/** Çekmecedeki ürün satırı: sepet kalemi + ekrana hazır metinler ve durumlar. */
export interface CekmeceKalemi {
  readonly cekiSatiriId: number;
  readonly projeNo: string;
  readonly tipAdi: string;
  readonly sandikNo: string;
  readonly siraNo: number;
  readonly barkodNo: string;
  readonly urun: string;
  readonly birim: string;
  readonly yeniSevk: boolean;
  readonly girebilirMetni: string;
  readonly miktarMetni: string;
  /** "Kalan 2,5 Adet Grid'de bekler": yazılan miktar tamamından azsa; değilse null. */
  readonly kalanMetni: string | null;
  readonly irsaliyesizVar: boolean;
  readonly irsaliyesizMetni: string;
  readonly irsaliyesizEkle: boolean;
  /** Gönderilecek irsaliyesiz kayıtların miktar kutuları (yalnız gönderilecekken ve miktarı biliniyorsa). */
  readonly kayitKutulari: readonly CekmeceKayitKutusu[];
  /** Sepete alındıktan sonra satırda beliren irsaliyesiz kayıt sayısı (elle eklenir). */
  readonly yeniIrsaliyesizSayisi: number;
  /** Miktar ya da içerik hatası (çeviri anahtarı). */
  readonly hata: string | null;
  /** Yeni sevkin sunucu engeli (liste yenilenince gelen) ya da son gönderimin engeli. */
  readonly engel: string | null;
}

export interface CekmeceKaydi {
  readonly kayitId: number;
  readonly projeNo: string;
  readonly tipAdi: string;
  readonly sandikNo: string;
  readonly barkodNo: string;
  readonly urun: string;
  readonly kutu: CekmeceKayitKutusu;
  readonly engel: string | null;
  /** 403 sonrası denetimde bulunamadıysa ya da yazılan miktar geçersizse hata anahtarı. */
  readonly hata: string | null;
}

/**
 * Grid Sahası seçim sepeti çekmecesi ("Seçilenler (N)"). Sepetin sahibi Grid Sahası ekranıdır; çekmece yalnız gösterir
 * ve değişiklikleri bildirir: satır başına miktar (varsayılan irsaliyeye girebilir miktarın tamamı; > 0, ≤ girebilir,
 * en çok 4 ondalık, ekran dilinin ondalık ayırıcısı, binlik ayırıcı reddedilir), "irsaliyesiz X de ekle", satırı ya da
 * kaydı çıkarma, irsaliyesiz kayıttan gönderilecek miktar (varsayılan kaydın tamamı; azı yazılırsa gönderilmeyen kısmın
 * sevki geri alınır), sepeti temizleme ve iki işlem: "İrsaliye oluştur", "Mevcut irsaliyeye ekle". Hatalı satır varken
 * işlemler kapalıdır. Son gönderimin engelleri ilgili satırda gösterilir. Sepete alındıktan sonra satırda beliren
 * irsaliyesiz kayıtlar kendiliğinden eklenmez: "yeni irsaliyesiz kayıt var (N)" işareti ve "Ekle" düğmesi çıkar.
 * Açılışta odak çekmeceye verilir.
 */
@Component({
  selector: 'app-irsaliye-sepeti',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslatePipe, TanimPenceresiDirective],
  templateUrl: './irsaliye-sepeti.component.html',
  styleUrl: './irsaliye-sepeti.component.scss',
})
export class IrsaliyeSepetiComponent implements AfterViewInit {
  private readonly translation = inject(TranslationService);

  readonly sepet = input.required<IrsaliyeSepeti>();
  /** Son gönderimin engelleri (`s<cekiSatiriId>` / `k<kayitId>` → mesaj). */
  readonly engeller = input<ReadonlyMap<string, string>>(new Map());

  readonly miktarDegisti = output<{ cekiSatiriId: number; metin: string }>();
  readonly kayitMiktarDegisti = output<{ kayitId: number; metin: string }>();
  readonly irsaliyesizDegisti = output<{ cekiSatiriId: number; acik: boolean }>();
  readonly satirCikar = output<number>();
  readonly yeniIrsaliyesizEkle = output<number>();
  readonly kayitCikar = output<number>();
  readonly temizle = output<void>();
  readonly irsaliyeOlustur = output<void>();
  readonly mevcutaEkle = output<void>();
  readonly kapandi = output<void>();

  readonly SINIR = IRSALIYE_SINIRI;

  readonly sayi = computed(() => sepetSayisi(this.sepet()));

  readonly kalemler = computed<CekmeceKalemi[]>(() => {
    const dil = this.translation.currentLang();
    const harita = this.engeller();
    const sepet = this.sepet();
    return sepet.kalemler.map((k) => {
      const kalan = sepetKalanMiktari(k, dil);
      const coklu = k.irsaliyesizKayitIdler.length > 1;
      const kutular = k.irsaliyesizEkle
        ? k.irsaliyesizKayitIdler.flatMap((id) => {
          const tamami = kalemKayitMiktari(k, id);
          return tamami === null ? [] : [this.kayitKutusu(sepet, id, tamami, k.birim, coklu, dil)];
        })
        : [];
      return {
        cekiSatiriId: k.cekiSatiriId,
        projeNo: k.projeNo,
        tipAdi: projeTipiBaglami(k.projeTipiId).ad,
        sandikNo: k.sandikNo,
        siraNo: k.siraNo,
        barkodNo: k.barkodNo,
        urun: k.urun,
        birim: k.birim,
        yeniSevk: yeniSevkVar(k),
        girebilirMetni: `${this.sayiMetni(k.girebilir, dil)} ${k.birim}`,
        miktarMetni: k.miktarMetni,
        kalanMetni: kalan === null ? null
          : this.translation.translate('GRID_SAHA.IRS_KALAN_BEKLER')
            .replace('{n}', `${this.sayiMetni(kalan, dil)} ${k.birim}`),
        irsaliyesizVar: k.irsaliyesizKayitIdler.length > 0,
        // Miktar bilinmiyorsa (satırda yeni kayıt belirdi) kayıt sayısı yazılır.
        irsaliyesizMetni: k.irsaliyesizMiktar === null
          ? this.translation.translate('GRID_SAHA.IRS_IRSALIYESIZ_KAYIT_DE_EKLE')
            .replace('{n}', String(k.irsaliyesizKayitIdler.length))
          : this.translation.translate('GRID_SAHA.IRS_IRSALIYESIZ_DE_EKLE')
            .replace('{n}', `${this.sayiMetni(k.irsaliyesizMiktar, dil)} ${k.birim}`),
        irsaliyesizEkle: k.irsaliyesizEkle,
        kayitKutulari: kutular,
        yeniIrsaliyesizSayisi: k.yeniIrsaliyesizKayitIdler.length,
        hata: sepetKalemHatasi(k, dil, sepet.kayitMiktarlari),
        engel: kalemEngeli(k, harita) ?? (yeniSevkVar(k) ? null : k.engel),
      };
    });
  });

  readonly kayitlar = computed<CekmeceKaydi[]>(() => {
    const dil = this.translation.currentLang();
    const harita = this.engeller();
    const sepet = this.sepet();
    return sepet.kayitlar.map((k) => ({
      kayitId: k.kayitId,
      projeNo: k.projeNo,
      tipAdi: projeTipiBaglami(k.projeTipiId).ad,
      sandikNo: k.sandikNo,
      barkodNo: k.barkodNo,
      urun: k.urun,
      kutu: this.kayitKutusu(sepet, k.kayitId, k.miktar, k.birim, false, dil),
      engel: harita.get(`k${k.kayitId}`) ?? null,
      hata: sepetKayitHatasi(k, dil, sepet.kayitMiktarlari),
    }));
  });

  /** İşlem düğmelerinin kapalı olma nedeni (çeviri anahtarı) ya da null. */
  /** İşlem engelinin ekran metni (sınır yer tutucuları doldurulmuş). */
  readonly islemEngeliMetni = computed(() => {
    const anahtar = this.islemEngeli();
    return anahtar ? sinirMetni(this.translation.translate(anahtar)) : null;
  });

  readonly islemEngeli = computed(() =>
    irsaliyeGovdesiHatasi(irsaliyeGovdesi(this.sepet(), this.translation.currentLang())));

  private readonly cekmece = viewChild<ElementRef<HTMLElement>>('cekmece');

  ngAfterViewInit(): void {
    this.cekmece()?.nativeElement.focus();
  }

  miktarYaz(cekiSatiriId: number, metin: string): void {
    this.miktarDegisti.emit({ cekiSatiriId, metin });
  }

  irsaliyesizSec(cekiSatiriId: number, acik: boolean): void {
    this.irsaliyesizDegisti.emit({ cekiSatiriId, acik });
  }

  kayitMiktarYaz(kayitId: number, metin: string): void {
    this.kayitMiktarDegisti.emit({ kayitId, metin });
  }

  private kayitKutusu(
    sepet: IrsaliyeSepeti,
    kayitId: number,
    tamami: number,
    birim: string,
    coklu: boolean,
    dil: string,
  ): CekmeceKayitKutusu {
    const metinler = sepet.kayitMiktarlari;
    const sonuc = kayitMiktariCoz(metinler, kayitId, tamami, dil);
    const kalan = kayitKalanMiktari(metinler, kayitId, tamami, dil);
    return {
      kayitId,
      etiket: coklu ? this.translation.translate('GRID_SAHA.IRS_KAYIT_NO').replace('{id}', String(kayitId)) : null,
      birim,
      metin: kayitMiktarMetni(metinler, kayitId, tamami, dil),
      tamamiMetni: `${this.sayiMetni(tamami, dil)} ${birim}`,
      kalanMetni: kalan === null ? null
        : this.translation.translate('GRID_SAHA.IRS_KAYIT_GERI_ALINIR')
          .replace('{n}', `${this.sayiMetni(kalan, dil)} ${birim}`),
      hata: sonuc.gecerli ? null : sonuc.hata,
    };
  }

  private sayiMetni(deger: number, dil: string): string {
    return deger.toLocaleString(dil === 'en' ? 'en-US' : 'tr-TR', { maximumFractionDigits: IRSALIYE_SINIRI.ondalik });
  }
}
