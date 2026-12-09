import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged, map, startWith, switchMap, tap } from 'rxjs';
import { ProjeMuduruService } from '../../../core/services/proje-muduru.service';
import { ProjeService } from '../../../core/services/proje.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import {
  PROJE_MUDURU_ADAY_EN_FAZLA,
  ProjeDto,
  ProjeMuduruAdayi,
  ProjeMuduruAtamaSonucu,
  onayaAlindi,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

/** Aday aramasında yazma bitene kadar beklenen süre (ms). */
export const ADAY_ARAMA_GECIKMESI = 300;

/** Aday listesinin satırı; "mevcut" projenin şu anki müdürüdür (şablonda karşılaştırma yapılmasın). */
export interface AdayGorunumu {
  readonly aday: ProjeMuduruAdayi;
  readonly mevcut: boolean;
}

/**
 * Projenin müdürünü atama/değiştirme penceresi (`PUT api/proje/{id}/proje-muduru`, gövde `{ kullaniciId }`). Proje
 * müdürü sistem kullanıcısıdır: aday listesi `proje-muduru-adaylari` ucundan aranır (en fazla 50; aynı ad iki kişide
 * rol adıyla ayırt edilir), yeni ad yazılmaz, kullanıcı oluşturulmaz. Projenin çekide okunan adı varsa sunucu o
 * yazılışı seçilen kullanıcıya hatırlar. Müdürü kaldırmak ayrı, açık onaylı satır işlemidir. Pencereyi yalnız
 * sunucunun istediği izinle (projenin tipinin okuma izni, proje-mudurleri W, proje-tum-projeler R) açan üst listedir.
 */
@Component({
  selector: 'app-proje-muduru-degistir',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, TanimPenceresiDirective],
  templateUrl: './proje-muduru-degistir.component.html',
  styleUrl: './proje-muduru-degistir.component.scss',
})
export class ProjeMuduruDegistirComponent implements OnInit {
  private readonly projeService = inject(ProjeService);
  private readonly muduruApi = inject(ProjeMuduruService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Müdürü atanacak proje; yalnız açılışta okunur. */
  readonly proje = input.required<ProjeDto>();
  readonly kaydedildi = output<ProjeMuduruAtamaSonucu>();
  readonly kapandi = output<void>();

  readonly ADAY_EN_FAZLA = PROJE_MUDURU_ADAY_EN_FAZLA;

  readonly acilanProje = signal<ProjeDto | null>(null);
  readonly arama = signal('');
  readonly adaylar = signal<readonly ProjeMuduruAdayi[]>([]);
  readonly adayYukleniyor = signal(true);
  readonly adayHatasi = signal<string | null>(null);
  readonly seciliKullaniciId = signal<number | null>(null);
  readonly kaydediliyor = signal(false);
  readonly denendi = signal(false);
  readonly hata = signal<string | null>(null);

  readonly adayGorunumleri = computed<AdayGorunumu[]>(() => {
    const mevcutId = this.acilanProje()?.projeMuduruKullaniciId ?? null;
    return this.adaylar().map((aday) => ({ aday, mevcut: aday.id === mevcutId }));
  });
  /** Sunucu sınırına ulaşıldı: daha fazla kullanıcı olabilir, arama daraltılmalı. */
  readonly sinirda = computed(() => this.adaylar().length >= this.ADAY_EN_FAZLA);
  /** Çekide okunan ad varsa hatırlanma notu (ad düz metin olarak yerleşir). */
  readonly cekideBilgi = computed<string | null>(() => {
    const ad = this.acilanProje()?.cekidekiProjeMuduru?.trim();
    return ad ? this.t('CEKIDE_BILGI').replace('{ad}', () => ad) : null;
  });
  /**
   * Alan hatasının çeviri anahtarı; ilk denemeden önce gösterilmez. Aynı kullanıcıya yeniden atama yalnız projede
   * çekide okunan ad yokken engellenir: ad varsa yeniden atama o yazılışı bu kullanıcıya hatırlatır (sunucu
   * `yazilisHatirlandi` ile bildirir).
   */
  readonly alanHatasi = computed<string | null>(() => {
    if (!this.denendi()) return null;
    const secili = this.seciliKullaniciId();
    if (secili === null) return 'PROJE_MUDURU.KULLANICI_SECIN';
    const proje = this.acilanProje();
    const cekideAdVar = !!proje?.cekidekiProjeMuduru?.trim();
    return !cekideAdVar && secili === proje?.projeMuduruKullaniciId ? 'PROJE_MUDURU.AYNI_MUDUR' : null;
  });

  private readonly aramaGirdisi = new Subject<string>();

  constructor() {
    this.aramaGirdisi
      .pipe(
        debounceTime(ADAY_ARAMA_GECIKMESI),
        map((metin) => metin.trim()),
        startWith(''),
        distinctUntilChanged(),
        tap(() => {
          this.adayYukleniyor.set(true);
          this.adayHatasi.set(null);
        }),
        switchMap((metin) => this.muduruApi.adaylar(metin)),
        takeUntilDestroyed(),
      )
      .subscribe((r) => {
        this.adayYukleniyor.set(false);
        if (!r.isSuccess || !r.value) {
          this.adaylar.set([]);
          this.adayHatasi.set(r.error || this.t('KULLANICI_LISTE_HATASI'));
          return;
        }
        this.adaylar.set(r.value);
      });
  }

  ngOnInit(): void {
    this.acilanProje.set(this.proje());
    this.seciliKullaniciId.set(null);
  }

  aramaDegisti(metin: string): void {
    this.arama.set(metin);
    this.aramaGirdisi.next(metin);
  }

  kullaniciSec(id: number): void {
    if (this.kaydediliyor()) return;
    this.seciliKullaniciId.set(id);
    this.hata.set(null);
  }

  kaydet(): void {
    const proje = this.acilanProje();
    if (!proje || this.kaydediliyor()) return;
    this.denendi.set(true);
    this.hata.set(null);
    const kullaniciId = this.seciliKullaniciId();
    if (this.alanHatasi() !== null || kullaniciId === null) return;
    this.kaydediliyor.set(true);
    this.projeService
      .projeMuduruAta(proje.id, { kullaniciId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((r) => {
        this.kaydediliyor.set(false);
        if (onayaAlindi(r)) {
          // Uç onaya bağlı değildir; yine de 202 gelirse uygulanmış sayılmaz: başarı mesajı ve yenileme yok.
          this.toast.info(this.t('ONAYA_ALINDI'));
          this.kapandi.emit();
          return;
        }
        if (!r.isSuccess || !r.value) {
          this.hata.set(r.error || this.t('ATANAMADI'));
          return;
        }
        const ad = r.value.kullaniciAdSoyad ?? '';
        const anahtar = r.value.yazilisHatirlandi ? 'ATANDI_HATIRLANDI' : 'ATANDI';
        this.toast.success(this.t(anahtar).replace('{ad}', () => ad));
        this.kaydedildi.emit(r.value);
      });
  }

  /** X, Vazgeç, arka plan ve Esc; kayıt sürerken kapanmaz (aday isteği kapanınca iptal olur). */
  kapat(): void {
    if (this.kaydediliyor()) return;
    this.kapandi.emit();
  }

  private t(anahtar: string): string {
    return this.translation.translate(`PROJE_MUDURU.${anahtar}`);
  }
}
