import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
  WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime, finalize, switchMap } from 'rxjs';
import { DashboardService } from '../../../core/services/dashboard.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ProjeTipi } from '../../../core/constants/enums';
import {
  DashboardOzetDto,
  DashboardProjeFilterOptionDto,
  DashboardProjeItemDto,
  DashboardProjeSandikDurumDto,
  DashboardProjeTipiOzetDto,
  DashboardSahayaAktarilanSandikDto,
  DashboardSandikDrillDownDto,
  DashboardSandikDurumDto,
} from '../../../shared/models/dashboard.model';
import { doldur } from '../ortak/pano-gorunum';

export type DetaySekmesi = 'projeler' | 'sandik' | 'saha';

interface AramaIstegi {
  metin: string;
  projeTipiId: number | null;
  sadeceSandikAktarimli: boolean;
}

const PROJE_SAYFA = 20;
const SAHA_SAYFA = 12;
const SANDIK_SAYFA = 20;

/**
 * Panonun alt bölümü: proje listesi, sandık durumu proje kırılımı (durum → sandık listesi) ve sahaya aktarılan
 * sandıklar. Eski dashboard'daki akış birebir korunur (aynı uçlar, süzgeçler ve "daha fazla" yüklemesi); yalnız tek
 * kartta sekmelere toplandı. Sekme içerikleri ilk açıldığında bir kez yüklenir.
 */
@Component({
  selector: 'app-operasyon-detaylari',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './operasyon-detaylari.component.html',
  styleUrls: ['../ortak/pano.scss', './operasyon-detaylari.component.scss'],
})
export class OperasyonDetaylariComponent implements OnInit {
  private readonly dashboard = inject(DashboardService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI;

  readonly ozet = input<DashboardOzetDto | null>(null);
  readonly ozetYukleniyor = input(false);
  /** Kullanıcının okuyabildiği proje tipleri (sunucudan). */
  readonly gorunenTipler = input.required<number[]>();

  protected t(anahtar: string): string {
    return this.translation.translate(`PANO.DETAY.${anahtar}`);
  }
  protected doldur = doldur;

  // ── Sekme ve tip süzgeci ─────────────────────────────────────────────────────────────────────
  readonly sekme = signal<DetaySekmesi>('projeler');
  readonly seciliTip = signal<number | null>(null);
  private readonly yuklenenSekmeler = new Set<DetaySekmesi>();

  /** Sahaya aktarım, saha projesi okunabiliyorsa anlamlıdır (sunucu kaynak ve hedefin ikisini de süzer). */
  readonly sahaSekmesiVar = computed(() => this.gorunenTipler().includes(ProjeTipi.Saha));

  readonly tipOzetleri = computed<DashboardProjeTipiOzetDto[]>(() => {
    const gorunen = new Set(this.gorunenTipler());
    return (this.ozet()?.projeTipiOzetleri ?? [])
      .filter((t) => gorunen.has(t.projeTipiId))
      .slice()
      .sort((a, b) => a.projeTipiId - b.projeTipiId);
  });

  readonly seciliTipOzeti = computed(() => {
    const id = this.seciliTip();
    return id == null ? null : (this.tipOzetleri().find((t) => t.projeTipiId === id) ?? null);
  });

  readonly toplamProje = computed(() => this.ozet()?.toplamProje ?? 0);

  // ── Projeler ────────────────────────────────────────────────────────────────────────────────
  readonly projeler = signal<DashboardProjeItemDto[]>([]);
  readonly projelerSayfa = signal(0);
  readonly projelerToplam = signal(0);
  readonly projelerDahaVar = signal(false);
  readonly projelerYukleniyor = signal(false);
  private projelerIstegi?: Subscription;

  // ── Sandık durumu ───────────────────────────────────────────────────────────────────────────
  readonly sandikDurumlari = computed<DashboardSandikDurumDto[]>(() => {
    const secili = this.seciliTipOzeti();
    const durumlar = secili?.sandikDurumOzetleri ?? this.ozet()?.sandikDurumOzetleri ?? [];
    return durumlar.slice().sort((a, b) => a.durumId - b.durumId);
  });
  readonly sandikToplam = computed(() => this.sandikDurumlari().reduce((t, d) => t + d.sandikSayisi, 0));

  readonly kirilimArama = signal('');
  readonly kirilimAcik = signal(false);
  readonly kirilimSecenekleri = signal<DashboardProjeFilterOptionDto[]>([]);
  readonly kirilimSecenekYukleniyor = signal(false);
  readonly kirilimProje = signal<DashboardProjeFilterOptionDto | null>(null);
  readonly kirilimDetay = signal<DashboardProjeSandikDurumDto | null>(null);
  readonly kirilimDetayYukleniyor = signal(false);
  private readonly kirilimAramaAkisi = new Subject<AramaIstegi>();
  private kirilimDetayIstegi?: Subscription;

  readonly durumSecili = signal<DashboardSandikDurumDto | null>(null);
  readonly durumSandiklari = signal<DashboardSandikDrillDownDto[]>([]);
  readonly durumArama = signal('');
  readonly durumSayfa = signal(0);
  readonly durumToplam = signal(0);
  readonly durumDahaVar = signal(false);
  readonly durumYukleniyor = signal(false);
  readonly durumHata = signal('');
  /** Başarısız istek boş veri gibi gösterilmez; sunucu mesajı (Takip kodu dahil) gösterilir. */
  readonly projelerHata = signal('');
  readonly kirilimHata = signal('');
  readonly sahaHata = signal('');
  private readonly durumAramaAkisi = new Subject<string>();
  private durumIstegi?: Subscription;

  // ── Sahaya aktarılan ────────────────────────────────────────────────────────────────────────
  readonly sahaKayitlari = signal<DashboardSahayaAktarilanSandikDto[]>([]);
  readonly sahaSayfa = signal(0);
  readonly sahaToplam = signal(0);
  readonly sahaDahaVar = signal(false);
  readonly sahaYukleniyor = signal(false);
  readonly sahaArama = signal('');
  readonly sahaAcik = signal(false);
  readonly sahaSecenekleri = signal<DashboardProjeFilterOptionDto[]>([]);
  readonly sahaSecenekYukleniyor = signal(false);
  readonly sahaProje = signal<DashboardProjeFilterOptionDto | null>(null);
  private readonly sahaAramaAkisi = new Subject<AramaIstegi>();
  private sahaIstegi?: Subscription;

  ngOnInit(): void {
    this.aramaAkisiniBagla(this.kirilimAramaAkisi, this.kirilimSecenekYukleniyor, this.kirilimSecenekleri);
    this.aramaAkisiniBagla(this.sahaAramaAkisi, this.sahaSecenekYukleniyor, this.sahaSecenekleri);
    this.durumAramaAkisi
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.durumSandiklariniYukle(true));
    this.destroyRef.onDestroy(() => {
      this.projelerIstegi?.unsubscribe();
      this.kirilimDetayIstegi?.unsubscribe();
      this.durumIstegi?.unsubscribe();
      this.sahaIstegi?.unsubscribe();
    });
    this.sekmeSec('projeler');
  }

  sekmeSec(sekme: DetaySekmesi): void {
    this.sekme.set(sekme);
    if (this.yuklenenSekmeler.has(sekme)) return;
    this.yuklenenSekmeler.add(sekme);
    if (sekme === 'projeler') this.projeleriYukle(true);
    if (sekme === 'saha') this.sahaKayitlariniYukle(true);
  }

  tipSec(tipId: number | null): void {
    if (this.seciliTip() === tipId) return;
    this.seciliTip.set(tipId);
    // Proje kırılımı seçimi tip süzgecine bağlıdır: tip değişince seçim düşer.
    this.kirilimTemizle(false);
    this.kirilimSecenekleri.set([]);
    if (this.yuklenenSekmeler.has('projeler')) this.projeleriYukle(true);
  }

  // ── Projeler ────────────────────────────────────────────────────────────────────────────────
  projeleriYukle(sifirla = false): void {
    if (!sifirla && (this.projelerYukleniyor() || !this.projelerDahaVar())) return;
    if (sifirla) {
      this.projelerIstegi?.unsubscribe();
      this.projeler.set([]);
      this.projelerSayfa.set(0);
      this.projelerToplam.set(0);
    }
    const sayfa = this.projelerSayfa() + 1;
    this.projelerHata.set('');
    this.projelerYukleniyor.set(true);
    this.projelerIstegi = this.dashboard
      .projeler(sayfa, PROJE_SAYFA, this.seciliTip())
      .pipe(finalize(() => this.projelerYukleniyor.set(false)))
      .subscribe((res) => {
        if (!res.isSuccess || !res.value) {
          this.projelerHata.set(res.error || this.t('YUKLENEMEDI'));
          return;
        }
        const v = res.value;
        this.projeler.update((mevcut) => (sifirla ? v.items : [...mevcut, ...v.items]));
        this.projelerSayfa.set(v.page);
        this.projelerToplam.set(v.totalCount);
        this.projelerDahaVar.set(v.hasMore);
      });
  }

  projeTonu(yuzde: number): string {
    if (yuzde >= 100) return 'success';
    if (yuzde >= 50) return 'info';
    if (yuzde >= 25) return 'warning';
    return 'danger';
  }

  calismaMetni(p: DashboardProjeItemDto): string {
    const gun = p.calismaGunSayisi ?? 0;
    const sevkEdildi = !!p.gerceklesenSevkTarihi;
    if (sevkEdildi) return doldur(this.t('CALISMA_SEVK'), gun);
    if (gun === 0) return this.t('CALISMA_BUGUN');
    return doldur(this.t('CALISMA_DEVAM'), gun);
  }

  // ── Sandık durumu: proje kırılımı ────────────────────────────────────────────────────────────
  kirilimOdak(): void {
    this.kirilimAcik.set(true);
    if (this.kirilimSecenekleri().length === 0) this.kirilimAra(this.kirilimArama());
  }

  kirilimYazildi(event: Event): void {
    const deger = (event.target as HTMLInputElement).value;
    this.kirilimArama.set(deger);
    this.kirilimAcik.set(true);
    const secili = this.kirilimProje();
    if (secili && deger !== this.secenekEtiketi(secili)) {
      this.kirilimTemizle(false);
      this.kirilimArama.set(deger);
    }
    this.kirilimAra(deger);
  }

  kirilimProjeSec(secenek: DashboardProjeFilterOptionDto): void {
    this.durumKapat();
    this.kirilimProje.set(secenek);
    this.kirilimArama.set(this.secenekEtiketi(secenek));
    this.kirilimAcik.set(false);
    this.kirilimDetayIstegi?.unsubscribe();
    this.kirilimDetay.set(null);
    this.kirilimHata.set('');
    this.kirilimDetayYukleniyor.set(true);
    this.kirilimDetayIstegi = this.dashboard
      .projeSandikDurumlari(secenek.id)
      .pipe(finalize(() => this.kirilimDetayYukleniyor.set(false)))
      .subscribe((res) => {
        this.kirilimDetay.set(res.isSuccess ? (res.value ?? null) : null);
        if (!res.isSuccess) this.kirilimHata.set(res.error || this.t('YUKLENEMEDI'));
      });
  }

  kirilimTemizle(kapat = true): void {
    this.durumKapat();
    this.kirilimDetayIstegi?.unsubscribe();
    this.kirilimProje.set(null);
    this.kirilimDetay.set(null);
    this.kirilimHata.set('');
    this.kirilimArama.set('');
    this.kirilimDetayYukleniyor.set(false);
    if (kapat) this.kirilimAcik.set(false);
  }

  kirilimKapatGecikmeli(): void {
    // Seçenek tıklaması bulanıklaştırmadan önce işlensin.
    setTimeout(() => this.kirilimAcik.set(false), 150);
  }

  private kirilimAra(metin: string): void {
    this.kirilimAramaAkisi.next({ metin, projeTipiId: this.seciliTip(), sadeceSandikAktarimli: false });
  }

  // ── Sandık durumu: durum → sandık listesi ────────────────────────────────────────────────────
  durumAcilabilir(durum: DashboardSandikDurumDto): boolean {
    return this.kirilimProje() !== null && durum.sandikSayisi > 0;
  }

  durumDegistir(durum: DashboardSandikDurumDto): void {
    if (!this.durumAcilabilir(durum)) return;
    if (this.durumSecili()?.durumId === durum.durumId) {
      this.durumKapat();
      return;
    }
    this.durumKapat();
    this.durumSecili.set(durum);
    this.durumSandiklariniYukle(true);
  }

  durumKapat(): void {
    this.durumIstegi?.unsubscribe();
    this.durumSecili.set(null);
    this.durumSandiklari.set([]);
    this.durumArama.set('');
    this.durumSayfa.set(0);
    this.durumToplam.set(0);
    this.durumDahaVar.set(false);
    this.durumYukleniyor.set(false);
    this.durumHata.set('');
  }

  durumAramaYazildi(event: Event): void {
    this.durumArama.set((event.target as HTMLInputElement).value);
    this.durumAramaAkisi.next(this.durumArama().trim());
  }

  durumAramaTemizle(): void {
    if (!this.durumArama()) return;
    this.durumArama.set('');
    this.durumAramaAkisi.next('');
  }

  durumSandiklariniYukle(sifirla = false): void {
    const proje = this.kirilimProje();
    const durum = this.durumSecili();
    if (!proje || !durum || durum.sandikSayisi <= 0) return;
    if (!sifirla && (this.durumYukleniyor() || !this.durumDahaVar())) return;
    const arama = this.durumArama().trim();
    if (sifirla) {
      this.durumIstegi?.unsubscribe();
      this.durumSandiklari.set([]);
      this.durumSayfa.set(0);
      this.durumToplam.set(arama ? 0 : durum.sandikSayisi);
    }
    const sayfa = this.durumSayfa() + 1;
    this.durumYukleniyor.set(true);
    this.durumHata.set('');
    this.durumIstegi = this.dashboard
      .projeDurumSandiklari(proje.id, durum.durumId, sayfa, SANDIK_SAYFA, arama)
      .pipe(finalize(() => this.durumYukleniyor.set(false)))
      .subscribe((res) => {
        if (!res.isSuccess || !res.value) {
          this.durumHata.set(res.error || this.t('SANDIK_LISTE_HATA'));
          return;
        }
        const v = res.value;
        this.durumSandiklari.update((mevcut) => {
          if (sifirla) return v.items;
          const kimlikler = new Set(mevcut.map((s) => s.sandikId));
          return [...mevcut, ...v.items.filter((s) => !kimlikler.has(s.sandikId))];
        });
        this.durumSayfa.set(v.page);
        this.durumToplam.set(v.totalCount);
        this.durumDahaVar.set(v.hasMore);
      });
  }

  // ── Sahaya aktarılan ────────────────────────────────────────────────────────────────────────
  sahaKayitlariniYukle(sifirla = false): void {
    if (!sifirla && (this.sahaYukleniyor() || !this.sahaDahaVar())) return;
    if (sifirla) {
      this.sahaIstegi?.unsubscribe();
      this.sahaKayitlari.set([]);
      this.sahaSayfa.set(0);
      this.sahaToplam.set(0);
    }
    const sayfa = this.sahaSayfa() + 1;
    this.sahaHata.set('');
    this.sahaYukleniyor.set(true);
    this.sahaIstegi = this.dashboard
      .sahayaAktarilanSandiklar(sayfa, SAHA_SAYFA, this.sahaProje()?.id ?? null)
      .pipe(finalize(() => this.sahaYukleniyor.set(false)))
      .subscribe((res) => {
        if (!res.isSuccess || !res.value) {
          this.sahaHata.set(res.error || this.t('YUKLENEMEDI'));
          return;
        }
        const v = res.value;
        this.sahaKayitlari.update((mevcut) => (sifirla ? v.items : [...mevcut, ...v.items]));
        this.sahaSayfa.set(v.page);
        this.sahaToplam.set(v.totalCount);
        this.sahaDahaVar.set(v.hasMore);
      });
  }

  sahaOdak(): void {
    this.sahaAcik.set(true);
    if (this.sahaSecenekleri().length === 0) this.sahaAra(this.sahaArama());
  }

  sahaYazildi(event: Event): void {
    const deger = (event.target as HTMLInputElement).value;
    this.sahaArama.set(deger);
    this.sahaAcik.set(true);
    const secili = this.sahaProje();
    if (secili && deger !== this.secenekEtiketi(secili)) {
      this.sahaProje.set(null);
      this.sahaKayitlariniYukle(true);
    }
    this.sahaAra(deger);
  }

  sahaProjeSec(secenek: DashboardProjeFilterOptionDto): void {
    this.sahaProje.set(secenek);
    this.sahaArama.set(this.secenekEtiketi(secenek));
    this.sahaAcik.set(false);
    this.sahaKayitlariniYukle(true);
  }

  sahaTemizle(): void {
    this.sahaProje.set(null);
    this.sahaArama.set('');
    this.sahaAcik.set(false);
    this.sahaKayitlariniYukle(true);
  }

  sahaKapatGecikmeli(): void {
    setTimeout(() => this.sahaAcik.set(false), 150);
  }

  private sahaAra(metin: string): void {
    this.sahaAramaAkisi.next({ metin, projeTipiId: null, sadeceSandikAktarimli: true });
  }

  // ── Ortak ───────────────────────────────────────────────────────────────────────────────────
  secenekEtiketi(secenek: DashboardProjeFilterOptionDto): string {
    return secenek.musteri ? `${secenek.projeNo} — ${secenek.musteri}` : secenek.projeNo;
  }

  tipIkonu(tipId: number): string {
    if (tipId === ProjeTipi.Saha) return 'ri-map-pin-line';
    if (tipId === ProjeTipi.Yedek) return 'ri-shield-star-line';
    return 'ri-folder-line';
  }

  durumIkonu(durumId: number): string {
    if (durumId === 2) return 'ri-loader-4-line';
    if (durumId === 3) return 'ri-lock-2-line';
    if (durumId === 4) return 'ri-truck-line';
    return 'ri-inbox-archive-line';
  }

  tarihMetni(deger: string | null, saatli = false): string {
    if (!deger) return '—';
    const d = new Date(deger);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(this.translation.currentLang() === 'en' ? 'en-GB' : 'tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      ...(saatli ? { hour: '2-digit', minute: '2-digit' } : {}),
    });
  }

  miktarMetni(deger: number): string {
    return Number(deger ?? 0).toLocaleString('tr-TR', { maximumFractionDigits: 4 });
  }

  /** Proje seçenek araması: yazım 250 ms beklenir, eski yanıt yenisini ezmez (switchMap). */
  private aramaAkisiniBagla(
    akis: Subject<AramaIstegi>,
    yukleniyor: WritableSignal<boolean>,
    hedef: WritableSignal<DashboardProjeFilterOptionDto[]>,
  ): void {
    akis
      .pipe(
        debounceTime(250),
        switchMap((i) => {
          yukleniyor.set(true);
          return this.dashboard
            .projeSecenekleri(i.metin, i.projeTipiId, i.sadeceSandikAktarimli, 30)
            .pipe(finalize(() => yukleniyor.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => hedef.set(res.isSuccess ? (res.value ?? []) : []));
  }

}
