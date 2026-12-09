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
import { TranslationService } from '../../../core/services/translation.service';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  IRSALIYE_SINIRI,
  IrsaliyeSepeti,
  irsaliyeGovdesi,
  irsaliyeGovdesiHatasi,
  sepetSayisi,
  sinirMetni,
} from '../ortak/irsaliye-sepeti';
import {
  IrsaliyeKalemSatiri,
  IrsaliyeKayitSatiri,
  irsaliyeKalemSatirlari,
  irsaliyeKayitSatirlari,
} from '../ortak/irsaliye-satirlari';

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
  styleUrls: ['./irsaliye-sepeti.component.scss', '../ortak/irsaliye-miktar.scss'],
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

  private readonly cevir = (anahtar: string) => this.translation.translate(anahtar);

  /** Satır modeli ve doğrulama İrsaliye penceresiyle ortaktır (`ortak/irsaliye-satirlari`). */
  readonly kalemler = computed<IrsaliyeKalemSatiri[]>(() =>
    irsaliyeKalemSatirlari(this.sepet(), this.engeller(), this.translation.currentLang(), this.cevir));

  readonly kayitlar = computed<IrsaliyeKayitSatiri[]>(() =>
    irsaliyeKayitSatirlari(this.sepet(), this.engeller(), this.translation.currentLang(), this.cevir));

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
}
