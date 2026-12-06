import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender,
  computed, inject, output, signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, of, switchMap } from 'rxjs';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, onayaAlindi } from '../../models/common.model';
import {
  KALITE_MADDE_ACIKLAMA_EN_FAZLA, KALITE_MADDE_BASLIK_EN_FAZLA, KALITE_MADDE_EN_FAZLA,
  KaliteMaddeTanimiDto,
} from '../../models/sandik-kalite-kontrol.model';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** Açık form: bir maddenin düzenlenmesi ya da yeni madde. */
type AcikForm = { tur: 'duzenle'; id: number } | { tur: 'ekle' };

/** Süren istek: hangi işlem, hangi madde (ekle'de null). */
interface SurenIslem {
  tur: 'ekle' | 'kaydet' | 'kaldir' | 'sira';
  id: number | null;
}

/** Şablonun hazır satırı. */
interface TanimSatiri extends KaliteMaddeTanimiDto {
  /** "3. Mühür ve ISPM 15 kontrolü" (düğme etiketleri ve sorular için). */
  ad: string;
  ilk: boolean;
  son: boolean;
  /** Bu satırın isteği sürüyor. */
  bekliyor: boolean;
}

/**
 * Kalite kontrol maddesi tanımlarının düzenleyicisi (C-20, parametrik liste): Kalite Kontrol
 * penceresinin "Maddeleri düzenle" modunda gömülü çalışır. Liste bütün proje tipleri için ortaktır;
 * değişiklik hiçbir sandığı değiştirmez (onaylılar onaylı kalır, yeni madde onaysızlarda istenir).
 *
 * - Açılışta `GET kalite-madde-tanimlari`; her komut (ekle, düzenle, kaldır, yukarı/aşağı) güncel
 *   aktif listeyi döner ve liste onunla yazılır. Hepsi sandik-kalite-maddeleri W ister; bileşen
 *   yalnız bu izinle gösterilir (pencere karar verir).
 * - Sınırlar sunucuyla aynıdır (başlık zorunlu ≤200, açıklama ≤1000, en az 1 / en fazla 20 aktif);
 *   düğmeler yalnız boşuna istek atılmasın diye kapanır, karar ve mesaj sunucunundur.
 * - Ret: sunucu mesajı; 409 (eşzamanlı değişiklik) ve 404'te form kapanır, liste yeniden yüklenir.
 * - İstek sürerken ya da soru açıkken bütün işlemler kilitlidir; açık form varken satır işlemleri
 *   kapalıdır (tek düzenleme). Pencere `mesgul` ve `taslakVar` ile kapatmayı denetler.
 */
@Component({
  selector: 'app-kalite-madde-tanimlari',
  standalone: true,
  imports: [NgTemplateOutlet, TranslatePipe],
  templateUrl: './kalite-madde-tanimlari.component.html',
  styleUrl: './kalite-madde-tanimlari.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KaliteMaddeTanimlariComponent implements OnInit {
  /** Sunucuda liste değişti (pencere kontrol listesini ve sandık kartlarını yeniler). */
  readonly degisti = output<void>();

  private readonly sandikService = inject(SandikService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly ts = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly BASLIK_EN_FAZLA = KALITE_MADDE_BASLIK_EN_FAZLA;
  readonly ACIKLAMA_EN_FAZLA = KALITE_MADDE_ACIKLAMA_EN_FAZLA;

  private readonly yuklemeIstegi = new Subject<void>();
  private yokEdildi = false;

  readonly tanimlar = signal<KaliteMaddeTanimiDto[]>([]);
  readonly yukleme = signal<'yukleniyor' | 'hata' | 'tamam'>('yukleniyor');
  readonly islem = signal<SurenIslem | null>(null);
  readonly soruluyor = signal(false);
  readonly form = signal<AcikForm | null>(null);
  readonly taslakBaslik = signal('');
  readonly taslakAciklama = signal('');
  /** Ekran okuyucu duyurusu (sıra değişimi). */
  readonly duyuru = signal('');

  readonly calisiyor = computed(() => this.islem() !== null);
  readonly duzenlenenId = computed(() => {
    const form = this.form();
    return form?.tur === 'duzenle' ? form.id : null;
  });
  readonly eklemeAcik = computed(() => this.form()?.tur === 'ekle');
  /** İstek sürüyor ya da soru açık: pencere kapatılamaz, moddan çıkılamaz. */
  readonly mesgul = computed(() => this.calisiyor() || this.soruluyor());
  /** Satır işlemleri (taşı, düzenle, kaldır, ekle) kapalı: meşgul ya da bir form açık. */
  readonly satirIslemleriKapali = computed(() => this.mesgul() || this.form() !== null);
  readonly sinirDolu = computed(() => this.tanimlar().length >= KALITE_MADDE_EN_FAZLA);
  readonly tekMadde = computed(() => this.tanimlar().length <= 1);
  readonly sinirNotu = computed(() =>
    this.t('SINIR_DOLU').replace('{n}', String(KALITE_MADDE_EN_FAZLA)));

  readonly satirlar = computed<TanimSatiri[]>(() => {
    const liste = this.tanimlar();
    const islem = this.islem();
    return liste.map((t, i) => ({
      ...t,
      ad: `${t.sira}. ${t.baslik}`,
      ilk: i === 0,
      son: i === liste.length - 1,
      bekliyor: islem?.id === t.id,
    }));
  });

  /** Açık formda kaydedilmemiş değişiklik var (kapatırken sorulur). */
  readonly taslakVar = computed(() => {
    const form = this.form();
    if (!form) return false;
    const baslik = this.taslakBaslik().trim();
    const aciklama = this.taslakAciklama().trim();
    if (form.tur === 'ekle') return baslik !== '' || aciklama !== '';
    const tanim = this.tanimlar().find((t) => t.id === form.id);
    return !!tanim && (baslik !== tanim.baslik || aciklama !== (tanim.aciklama ?? ''));
  });
  /** Kaydet/Ekle: başlık dolu ve (düzenlemede) değişmiş. */
  readonly kaydedilebilir = computed(() =>
    !this.mesgul() && this.taslakBaslik().trim() !== '' &&
    (this.form()?.tur === 'ekle' || this.taslakVar()));

  constructor() {
    this.destroyRef.onDestroy(() => (this.yokEdildi = true));
    this.yuklemeIstegi.pipe(
      switchMap(() => {
        this.yukleme.set('yukleniyor');
        return this.sandikService.kaliteMaddeTanimlari().pipe(
          catchError(() => of<ApiResult<KaliteMaddeTanimiDto[]>>({ isSuccess: false })));
      }),
      takeUntilDestroyed(),
    ).subscribe((res) => {
      if (res.isSuccess && res.value) {
        this.tanimlar.set(this.sirala(res.value));
        this.yukleme.set('tamam');
      } else {
        this.yukleme.set(this.tanimlar().length ? 'tamam' : 'hata');
        this.toast.error(res.error ?? this.t('YUKLENEMEDI'));
      }
    });
  }

  ngOnInit(): void {
    this.yukle();
  }

  t(anahtar: string): string {
    return this.ts.translate(`KALITE_MADDELERI.${anahtar}`);
  }

  yukle(): void {
    this.yuklemeIstegi.next();
  }

  duzenlemeyiAc(tanim: KaliteMaddeTanimiDto): void {
    if (this.satirIslemleriKapali()) return;
    this.taslakBaslik.set(tanim.baslik);
    this.taslakAciklama.set(tanim.aciklama ?? '');
    this.form.set({ tur: 'duzenle', id: tanim.id });
    this.odakla('#kmt-baslik');
  }

  eklemeyiAc(): void {
    if (this.satirIslemleriKapali() || this.sinirDolu()) return;
    this.taslakBaslik.set('');
    this.taslakAciklama.set('');
    this.form.set({ tur: 'ekle' });
    this.odakla('#kmt-baslik');
  }

  /** Formdan vazgeç; odak formu açan düğmeye döner. */
  formuKapat(): void {
    if (this.mesgul()) return;
    const form = this.form();
    this.form.set(null);
    if (form?.tur === 'duzenle') this.odakla(`[data-tanim="${form.id}"] .kmt-duzenle`);
    else if (form) this.odakla('.kmt-ekle');
  }

  baslikYazildi(olay: Event): void {
    this.taslakBaslik.set((olay.target as HTMLInputElement).value);
  }

  aciklamaYazildi(olay: Event): void {
    this.taslakAciklama.set((olay.target as HTMLTextAreaElement).value);
  }

  formuGonder(olay: Event): void {
    olay.preventDefault();
    const form = this.form();
    if (!form || !this.kaydedilebilir()) return;
    const aciklama = this.taslakAciklama().trim();
    const govde = { baslik: this.taslakBaslik().trim(), aciklama: aciklama || null };
    if (form.tur === 'ekle') {
      this.calistir({ tur: 'ekle', id: null }, this.sandikService.kaliteMaddeTanimiEkle(govde),
        this.t('EKLENDI'), () => {
          this.form.set(null);
          this.odakla('.kmt-ekle');
        });
    } else {
      this.calistir({ tur: 'kaydet', id: form.id },
        this.sandikService.kaliteMaddeTanimiGuncelle(form.id, govde), this.t('GUNCELLENDI'), () => {
          this.form.set(null);
          this.odakla(`[data-tanim="${form.id}"] .kmt-duzenle`);
        });
    }
  }

  /** Maddeyi bir yukarı (-1) ya da aşağı (+1) taşır; bütün aktif kimlikler yeni sırayla gider. */
  tasi(tanim: TanimSatiri, yon: -1 | 1): void {
    if (this.satirIslemleriKapali()) return;
    const ids = this.tanimlar().map((t) => t.id);
    const i = ids.indexOf(tanim.id);
    const j = i + yon;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    this.calistir({ tur: 'sira', id: tanim.id }, this.sandikService.kaliteMaddeTanimlariSirala(ids),
      null, (liste) => {
        const yeni = liste.find((t) => t.id === tanim.id);
        if (yeni) {
          this.duyuru.set(this.t('SIRA_DUYURU').replace('{madde}', yeni.baslik)
            .replace('{sira}', String(yeni.sira)));
        }
        // Odak taşınan satırda kalır; kenara geldiyse (düğme kapandı) öbür yön düğmesine geçer.
        const satir = `[data-tanim="${tanim.id}"]`;
        this.odakla(`${satir} ${yon < 0 ? '.kmt-yukari' : '.kmt-asagi'}`,
          `${satir} ${yon < 0 ? '.kmt-asagi' : '.kmt-yukari'}`);
      });
  }

  async kaldir(tanim: TanimSatiri): Promise<void> {
    if (this.satirIslemleriKapali() || this.tekMadde()) return;
    this.soruluyor.set(true);
    let onay: boolean;
    try {
      onay = await this.confirm.ask({
        title: this.t('KALDIR_SORU_BASLIK'),
        message: this.t('KALDIR_SORU_MESAJ')
          .replace('{madde}', `<strong>${duzMetin(tanim.ad)}</strong>`),
        confirmText: this.t('KALDIR_SORU_ONAY'),
        cancelText: this.t('VAZGEC'),
        type: 'danger',
      });
    } finally {
      this.soruluyor.set(false);
    }
    if (!onay || this.yokEdildi || this.mesgul()) return;
    const index = this.tanimlar().findIndex((t) => t.id === tanim.id);
    const istek = this.sandikService.kaliteMaddeTanimiKaldir(tanim.id);
    this.calistir({ tur: 'kaldir', id: tanim.id }, istek, this.t('KALDIRILDI'), (liste) => {
      // Odak aynı yerdeki maddeye (yoksa öncekine, o da yoksa ekle düğmesine) geçer.
      const sonraki = liste[Math.min(index, liste.length - 1)];
      const hedef = sonraki ? `[data-tanim="${sonraki.id}"] .kmt-duzenle` : '.kmt-ekle';
      this.odakla(hedef, '.kmt-ekle');
    });
  }

  private calistir(
    islem: SurenIslem,
    istek: Observable<ApiResult<KaliteMaddeTanimiDto[]>>,
    basariMesaji: string | null,
    sonra: (liste: KaliteMaddeTanimiDto[]) => void,
  ): void {
    this.islem.set(islem);
    istek.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.islem.set(null);
        if (!res.isSuccess) {
          this.toast.error(res.error ?? this.t('HATA'));
          // Eşzamanlı değişiklik ya da madde artık yok: ekrandaki liste eski, güncelini getir.
          if (res.statusCode === 409 || res.statusCode === 404) {
            this.form.set(null);
            this.yukle();
          } else if (islem.tur === 'sira' || islem.tur === 'kaldir') {
            // Bayat listeyle sıralama ya da son maddeyi kaldırma 400 döner: form yok, güncel listeyi getir.
            this.yukle();
          }
          return;
        }
        if (onayaAlindi(res)) {
          this.toast.info(this.t('ONAYA_GONDERILDI'));
          return;
        }
        const liste = res.value ? this.sirala(res.value) : null;
        if (liste) this.tanimlar.set(liste);
        else this.yukle();
        this.degisti.emit();
        if (basariMesaji) this.toast.success(basariMesaji);
        sonra(liste ?? this.tanimlar());
      },
      error: () => {
        this.islem.set(null);
        this.toast.error(this.t('ILETISIM'));
      },
    });
  }

  private sirala(liste: KaliteMaddeTanimiDto[]): KaliteMaddeTanimiDto[] {
    return [...liste].sort((a, b) => a.sira - b.sira);
  }

  /** Çizimden sonra ilk uygun (var ve kapalı değil) öğeye odaklanır. */
  private odakla(...seciciler: string[]): void {
    afterNextRender(() => {
      const kok = this.host.nativeElement;
      if (!kok.isConnected) return;
      for (const secici of seciciler) {
        const oge = kok.querySelector<HTMLElement>(secici);
        if (oge && !(oge as HTMLButtonElement).disabled) {
          oge.focus();
          return;
        }
      }
    }, { injector: this.injector });
  }
}
