import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AmbalajService } from '../../../core/services/ambalaj.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  AmbalajBagimsizSandikDto,
  AmbalajIcSandikSablonDto,
  AmbalajKullaniciSecenegiDto,
  AmbalajUretimKalemDto,
  onayaAlindi,
} from '../../../shared/models';
import {
  icSandikSablonEtiketi,
  planIcSandikFormHatasi,
  planIcSandikIstegi,
} from './plan-ic-sandiklari';

/**
 * Üretim planı penceresinde bir proje sandığının altındaki iç sandıklar ve kayıtlı tipten iç sandık ekleme formu.
 * Kayıt Özel Sandıklar'daki iç sandık kaydıdır (aynı uç); silme ve düzenleme orada, finansa aktarma ve geri alma
 * Özel Sandıklar'ın finans panelinde yapılır.
 * Düğmenin görünürlüğü (sekme, izin, ambalaj kararı) üst bileşende belirlenir.
 */
@Component({
  selector: 'app-plan-ic-sandiklari',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './plan-ic-sandiklari.component.html',
  styleUrl: './plan-ic-sandiklari.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanIcSandiklariComponent {
  private readonly ambalajService = inject(AmbalajService);
  private readonly toastService = inject(ToastService);
  private readonly translation = inject(TranslationService);

  projeId = input.required<number>();
  /** İç sandığın gireceği proje sandığı (plan kaynak satırı). */
  kalem = input.required<AmbalajUretimKalemDto>();
  icSandiklar = input<readonly AmbalajBagimsizSandikDto[]>([]);
  /** Yalnız aktif iç sandık tipleri. */
  sablonlar = input<readonly AmbalajIcSandikSablonDto[]>([]);
  talepEdenler = input<readonly AmbalajKullaniciSecenegiDto[]>([]);
  talepEdenlerYukleniyor = input(false);
  formAcik = input(false);

  /** Kayıt uygulandı; üst bileşen planı yeniden yükler. 202'de yayılmaz. */
  eklendi = output<void>();
  kapat = output<void>();
  /** Kaydın Özel Sandıklar finans panelini (aktar / geri al) açar. */
  finansPaneliAc = output<AmbalajBagimsizSandikDto>();

  sablonId = signal<number | undefined>(undefined);
  adet = signal(1);
  talepEdenId = signal<number | undefined>(undefined);
  talepEdenManuel = signal(false);
  talimatVeren = signal('');
  kaydediliyor = signal(false);

  sablonSecenekleri = computed(() =>
    this.sablonlar().map((sablon) => ({ id: sablon.id, etiket: icSandikSablonEtiketi(sablon) })),
  );
  /** Sistem kullanıcısı listesi boşsa isteyen elle yazılır. */
  elleGiris = computed(
    () =>
      this.talepEdenManuel() ||
      (!this.talepEdenlerYukleniyor() && this.talepEdenler().length === 0),
  );
  aktarilmayanVar = computed(() => this.icSandiklar().some((sandik) => !sandik.uretimeAlindi));
  baslik = computed(() => this.t('IC_ADD_TITLE').replace('{no}', this.kalem().sandikNo));
  listeEtiketi = computed(() => this.t('IC_LIST_LABEL').replace('{no}', this.kalem().sandikNo));

  t(key: string): string {
    return this.translation.translate(`URETIM_V2.${key}`);
  }

  talepEdenSecildi(id: number | undefined): void {
    const secilen = id ? Number(id) : undefined;
    this.talepEdenId.set(secilen);
    this.talimatVeren.set(this.talepEdenler().find((k) => k.id === secilen)?.adSoyad ?? '');
  }

  talepEdenManuelDegisti(manuel: boolean): void {
    this.talepEdenManuel.set(!!manuel);
    this.talepEdenId.set(undefined);
    this.talimatVeren.set('');
  }

  vazgec(): void {
    if (this.kaydediliyor()) return;
    this.formuSifirla();
    this.kapat.emit();
  }

  ekle(): void {
    if (this.kaydediliyor()) return;
    const ustKaynakSandikId = this.kalem().kaynakSandikId;
    if (!ustKaynakSandikId) return;
    const sablon = this.sablonlar().find((item) => item.id === this.sablonId());
    const adet = Number(this.adet());
    const hata = planIcSandikFormHatasi(sablon, adet, this.talimatVeren());
    if (hata || !sablon) {
      this.toastService.warning(this.t(hata ?? 'IC_ADD_TEMPLATE_REQUIRED'));
      return;
    }
    const istek = planIcSandikIstegi(
      this.projeId(),
      ustKaynakSandikId,
      sablon,
      adet,
      this.talimatVeren(),
    );
    this.kaydediliyor.set(true);
    this.ambalajService
      .bagimsizSandikEkle(istek)
      .pipe(finalize(() => this.kaydediliyor.set(false)))
      .subscribe((sonuc) => {
        // 202: istek onaya gönderildi, kayıt henüz yok; başarı mesajı ve plan yenileme yapılmaz.
        // Form kapanır ki ikinci tıklama ikinci onay talebi açmasın.
        if (onayaAlindi(sonuc)) {
          this.toastService.info(this.t('PENDING'));
          this.formuSifirla();
          this.kapat.emit();
          return;
        }
        if (sonuc.isSuccess) {
          this.toastService.success(this.t('IC_ADD_SAVED'));
          this.formuSifirla();
          this.eklendi.emit();
          return;
        }
        this.toastService.error(sonuc.error ?? this.t('IC_ADD_ERROR'));
      });
  }

  private formuSifirla(): void {
    this.sablonId.set(undefined);
    this.adet.set(1);
    this.talepEdenId.set(undefined);
    this.talepEdenManuel.set(false);
    this.talimatVeren.set('');
  }
}
