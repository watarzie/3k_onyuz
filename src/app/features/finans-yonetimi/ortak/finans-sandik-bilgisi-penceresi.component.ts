import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  afterNextRender,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { FinansService } from '../../../core/services/finans.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { onayaAlindi } from '../../../shared/models/common.model';
import { FinansOzelIsSandikBilgisiRequest } from '../../../shared/models/finans.model';
import {
  FINANS_SANDIK_ACIKLAMA_EN_FAZLA,
  finansSandikBilgisiHatasi,
  finansSandikBilgisiNormal,
  finansSayiGirisi,
} from './finans-sandik-bilgisi';

/**
 * Sunucu kaydı artık düzenlenebilir değilse (404 yok / özel iş değil, 409 iptal edilmiş) liste
 * yenilenmelidir.
 */
const KAYIT_DEGISTI_DURUMLARI = [404, 409];

/**
 * Tek seferlik (özel) işin "Sandık bilgisi / açıklama" penceresi (İş Takibi aylık listesi ve
 * Münferit İşler). Ölçü, net/brüt kg ve açıklama tutarı değiştirmez; PO açılmış işte de düzeltilir,
 * boş bırakılan alan sunucuda temizlenir. Düğmenin izni (iş düzenleme sekmeleri) ve iptal durumu
 * çağıran ekranda denetlenir; sunucu aynısını yeniden uygular. Açılınca odak Boy alanına gider, Esc
 * kapatır, kapanınca odak mümkünse pencereyi açan öğeye döner.
 */
@Component({
  selector: 'app-finans-sandik-bilgisi-penceresi',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './finans-sandik-bilgisi-penceresi.component.html',
  styleUrl: './finans-sandik-bilgisi-penceresi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'kapat()' },
})
export class FinansSandikBilgisiPenceresiComponent {
  private readonly service = inject(FinansService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translation = inject(TranslationService);
  t(key: string): string {
    return this.translation.translate(`FINANS_V2.${key}`);
  }

  /** Özel işin kimliği (iş kaydı kimliği; aylık satırda ozelIsId). */
  readonly isId = input.required<number>();
  /** Pencere başlığındaki özet: iş adı ve proje/müşteri. */
  readonly isAdi = input('');
  readonly altBaslik = input('');
  /** Kayıtlı değerler; pencere bunlarla dolu açılır. */
  readonly bilgi = input.required<FinansOzelIsSandikBilgisiRequest>();
  readonly kaydedildi = output<void>();
  readonly kapandi = output<void>();
  /**
   * Sunucu kaydı değişmiş (404/409): pencere hatayı göstermeye devam eder, ebeveyn listeyi yeniler.
   */
  readonly kayitDegisti = output<void>();

  readonly aciklamaEnFazla = FINANS_SANDIK_ACIKLAMA_EN_FAZLA;
  readonly boy = linkedSignal<number | null>(() => this.bilgi().boy ?? null);
  readonly en = linkedSignal<number | null>(() => this.bilgi().en ?? null);
  readonly yukseklik = linkedSignal<number | null>(() => this.bilgi().yukseklik ?? null);
  readonly netKg = linkedSignal<number | null>(() => this.bilgi().netKg ?? null);
  readonly grossKg = linkedSignal<number | null>(() => this.bilgi().grossKg ?? null);
  readonly aciklama = linkedSignal<string>(() => this.bilgi().aciklama ?? '');
  readonly hata = signal('');
  readonly kaydediliyor = signal(false);

  private readonly boyGiris = viewChild<ElementRef<HTMLInputElement>>('boyGiris');
  private readonly enGiris = viewChild<ElementRef<HTMLInputElement>>('enGiris');
  private readonly yukseklikGiris = viewChild<ElementRef<HTMLInputElement>>('yukseklikGiris');
  private readonly netKgGiris = viewChild<ElementRef<HTMLInputElement>>('netKgGiris');
  private readonly grossKgGiris = viewChild<ElementRef<HTMLInputElement>>('grossKgGiris');

  constructor() {
    // Pencereyi açan öğe (menüdeki düğme); kapanınca odak oraya, görünmüyorsa menünün
    // tetikleyicisine döner.
    const tetikleyici = inject(DOCUMENT).activeElement;
    afterNextRender(() => this.boyGiris()?.nativeElement.focus());
    this.destroyRef.onDestroy(() => odagiGeriVer(tetikleyici));
  }

  kapat(): void {
    if (!this.kaydediliyor()) this.kapandi.emit();
  }

  kaydet(): void {
    if (this.kaydediliyor()) return;
    // Tarayıcının çözemediği yazım ("1e", "-") modele null gelir; kayıtlı değer sessizce silinmesin
    // diye hata sayılır.
    const sandik = finansSandikBilgisiNormal({
      boy: finansSayiGirisi(this.boy(), this.boyGiris()?.nativeElement),
      en: finansSayiGirisi(this.en(), this.enGiris()?.nativeElement),
      yukseklik: finansSayiGirisi(this.yukseklik(), this.yukseklikGiris()?.nativeElement),
      netKg: finansSayiGirisi(this.netKg(), this.netKgGiris()?.nativeElement),
      grossKg: finansSayiGirisi(this.grossKg(), this.grossKgGiris()?.nativeElement),
    });
    const hata = finansSandikBilgisiHatasi(sandik);
    if (hata) {
      this.hata.set(this.t(hata));
      return;
    }
    const aciklama = this.aciklama().trim();
    if (aciklama.length > FINANS_SANDIK_ACIKLAMA_EN_FAZLA) {
      this.hata.set(this.t('CRATE_INFO_DESCRIPTION_TOO_LONG'));
      return;
    }
    const istek: FinansOzelIsSandikBilgisiRequest = { ...sandik, aciklama: aciklama || null };
    this.hata.set('');
    this.kaydediliyor.set(true);
    this.service
      .ozelIsSandikBilgisiGuncelle(this.isId(), istek)
      .pipe(
        finalize(() => this.kaydediliyor.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((r) => {
        // Uç onaya düşmez; yine de 202 gelirse uygulanmış gibi davranılmaz.
        if (onayaAlindi(r)) {
          this.toast.info(this.t('APPROVAL_PENDING'));
          this.kapandi.emit();
          return;
        }
        if (!r.isSuccess) {
          this.hata.set(r.error ?? this.t('CRATE_INFO_SAVE_ERROR'));
          if (r.statusCode !== undefined && KAYIT_DEGISTI_DURUMLARI.includes(r.statusCode)) {
            this.kayitDegisti.emit();
          }
          return;
        }
        this.toast.success(this.t('CRATE_INFO_SAVED'));
        this.kaydedildi.emit();
      });
  }
}

/** Odağı pencereyi açan öğeye verir; öğe kapanmış bir menünün satırıysa menünün tetikleyicisine. */
function odagiGeriVer(oge: Element | null): void {
  if (!(oge instanceof HTMLElement) || !oge.isConnected) return;
  if (oge.getClientRects().length) {
    oge.focus();
    return;
  }
  oge.closest('app-islemler-menusu')?.querySelector<HTMLElement>('[aria-haspopup="menu"]')?.focus();
}
