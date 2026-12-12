import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { PermissionService } from '../../core/services/permission.service';
import { TranslationService } from '../../core/services/translation.service';
import { YETKI } from '../../core/constants/yetki-kodlari';
import { DepoLokasyon, SandikDurum } from '../../core/constants/enums';
import {
  DashboardGenelBakisDto,
  DashboardOzetDto,
} from '../../shared/models/dashboard.model';
import { PanoKpiComponent } from './pano-kpi/pano-kpi.component';
import { OperasyonNabziComponent } from './operasyon-nabzi/operasyon-nabzi.component';
import { SevkTakvimiComponent } from './sevk-takvimi/sevk-takvimi.component';
import { BekleyenIslerimComponent } from './bekleyen-islerim/bekleyen-islerim.component';
import { SonHareketlerComponent } from './son-hareketler/son-hareketler.component';
import { OperasyonDetaylariComponent } from './operasyon-detaylari/operasyon-detaylari.component';
import {
  degisimHesapla,
  doldur,
  hazirlikYuzdesi,
  ilkAd,
  sandikAkisi,
  selamAnahtari,
  sonHaftalar,
} from './ortak/pano-gorunum';

interface HizliErisim {
  rota: string;
  ikon: string;
  anahtar: string;
  izin: string;
}

/** Karşılama şeridindeki kısayollar; her biri hedef ekranın menü izniyle görünür. */
const HIZLI_ERISIMLER: readonly HizliErisim[] = [
  { rota: '/projeler', ikon: 'ri-folder-3-line', anahtar: 'HIZLI.PROJELER', izin: YETKI.PROJE.AKTIF_PROJELER },
  { rota: '/gunluk-sandik-takibi', ikon: 'ri-calendar-todo-line', anahtar: 'HIZLI.GUNLUK', izin: YETKI.SANDIK.GUNLUK_SANDIK_TAKIBI },
  { rota: '/projeler/sevkiyatlar', ikon: 'ri-truck-line', anahtar: 'HIZLI.SEVKIYATLAR', izin: YETKI.PROJE.SEVKIYATLAR },
  { rota: '/depo-durumu', ikon: 'ri-store-2-line', anahtar: 'HIZLI.DEPO', izin: YETKI.DEPO_DURUMU },
];

/**
 * Portföy çubuğunun dilimleri. Eksik sevk edilen proje de sevk edilmiştir; panoda ayrı dilim olarak gösterilmez
 * (iş kararı 2026-12-13), "Sevk edildi" dilimine katılır.
 * Dilimlerin renk anahtarı pano.scss'teki --pano-durum-* ile aynı anlamı taşır. */
const PORTFOY_DILIMLERI = [
  { anahtar: 'hazirlanan', etiket: 'PORTFOY.HAZIRLANIYOR', renk: 2 },
  { anahtar: 'tamamlanan', etiket: 'PORTFOY.TAMAMLANDI', renk: 3 },
  { anahtar: 'sevk', etiket: 'PORTFOY.SEVK_EDILDI', renk: 4 },
] as const;

/** Depo çubuk rengi sayısı; renk depo kimliğine bağlıdır, sıralamaya değil. */
const DEPO_RENK_SAYISI = 5;

/**
 * Yönetim panosu. Bölümler sunucunun izin ve görünürlük kararına göre gelir: `genel-bakis` yanıtında `null` olan bölüm
 * hiç çizilmez. Ambalaj ve Finans verisi bu ekranda yoktur.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    PanoKpiComponent,
    OperasyonNabziComponent,
    SevkTakvimiComponent,
    BekleyenIslerimComponent,
    SonHareketlerComponent,
    OperasyonDetaylariComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./ortak/pano.scss', './dashboard.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit {
  private readonly dashboard = inject(DashboardService);
  private readonly translation = inject(TranslationService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI;

  protected t(anahtar: string): string {
    return this.translation.translate(`PANO.${anahtar}`);
  }
  protected doldur = doldur;

  readonly genel = signal<DashboardGenelBakisDto | null>(null);
  readonly ozet = signal<DashboardOzetDto | null>(null);

  readonly genelYukleniyor = signal(true);
  readonly ozetYukleniyor = signal(true);
  readonly hata = signal(false);
  /** Sunucunun hata mesajı ("Takip: …" eki dahil); 403'te ayrı izin durumu gösterilir. */
  readonly hataMetni = signal('');
  readonly yetkisiz = signal(false);
  /** Bölüm istekleri başarısızsa veri "yok" gibi gösterilmez. */
  readonly ozetHata = signal('');
  readonly yenileniyor = computed(() => this.genelYukleniyor() || this.ozetYukleniyor());

  // ── Karşılama ───────────────────────────────────────────────────────────────────────────────
  readonly simdi = computed(() => {
    const z = this.genel()?.olusturmaZamani;
    const d = z ? new Date(z) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  });

  readonly selam = computed(() => {
    const ad = ilkAd(this.auth.currentUser()?.adSoyad);
    const selam = this.translation.translate(selamAnahtari(this.simdi().getHours()));
    return { selam, ad };
  });

  readonly tarihMetni = computed(() =>
    new Intl.DateTimeFormat(this.translation.currentLang() === 'en' ? 'en-GB' : 'tr-TR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(this.simdi()),
  );

  readonly guncellemeSaati = computed(() =>
    new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(this.simdi()),
  );

  readonly hizliErisimler = computed(() =>
    HIZLI_ERISIMLER.filter((h) => this.permissions.hasAccess(h.izin)),
  );

  /** Günün özeti: yalnız izinli bölümlerden gelen sayılar. */
  readonly gununOzeti = computed(() => {
    const g = this.genel();
    if (!g) return [];
    const parcalar: { anahtar: string; ikon: string; metin: string; ton: string }[] = [];
    if (g.operasyon) {
      parcalar.push({
        anahtar: 'kapanan',
        ikon: 'ri-lock-2-line',
        metin: doldur(this.t('GUN.KAPANAN'), g.operasyon.bugunKapananSandik.toLocaleString('tr-TR')),
        ton: 'yesil',
      });
      parcalar.push({
        anahtar: 'sevk',
        ikon: 'ri-truck-line',
        metin: doldur(this.t('GUN.SEVK'), g.operasyon.bugunSevkEdilenSandik.toLocaleString('tr-TR')),
        ton: 'mavi',
      });
    }
    if (g.onaylar && g.onaylar.bekleyenSayisi > 0) {
      parcalar.push({
        anahtar: 'onay',
        ikon: 'ri-checkbox-multiple-line',
        metin: doldur(this.t('GUN.ONAY'), g.onaylar.bekleyenSayisi.toLocaleString('tr-TR')),
        ton: 'turuncu',
      });
    }
    return parcalar;
  });

  // ── KPI ─────────────────────────────────────────────────────────────────────────────────────
  readonly operasyon = computed(() => this.genel()?.operasyon ?? null);

  /** Bu hafta henüz sürüyor; tamamlanmış geçen haftayla yüzde kıyası yanıltır, geçen haftanın sayısı yazılır. */
  readonly gecenHaftaMetni = computed(() => {
    const o = this.operasyon();
    return o ? doldur(this.t('KPI.GECEN_HAFTA'), o.gecenHaftaKapananSandik.toLocaleString('tr-TR')) : '';
  });

  readonly sevkDegisimi = computed(() => {
    const o = this.operasyon();
    return o ? degisimHesapla(o.son30GunSevkEdilenSandik, o.onceki30GunSevkEdilenSandik) : null;
  });

  readonly kapananEgilim = computed(() => sonHaftalar(this.operasyon()?.haftalikEgilim ?? [], 'kapananSandik'));
  readonly sevkEgilim = computed(() => sonHaftalar(this.operasyon()?.haftalikEgilim ?? [], 'sevkEdilenSandik'));

  // ── Sandık akışı ve depo ────────────────────────────────────────────────────────────────────
  readonly akis = computed(() => sandikAkisi(this.operasyon()?.sandikDurumlari ?? []));
  readonly akisToplam = computed(() => this.akis().reduce((t, a) => t + a.sayi, 0));
  /** Kapanmış ama henüz sevk edilmemiş sandıklar (durum 3): sevkiyata hazır iş yükü. */
  readonly sevkeHazirSandik = computed(
    () => this.akis().find((a) => a.durumId === SandikDurum.Hazir)?.sayi ?? 0,
  );
  /** Kapanmış veya sevk edilmiş sandıkların payı (durum 3 ve 4). */
  readonly akisHazirYuzde = computed(() => {
    const hazir = this.akis()
      .filter((a) => a.durumId === SandikDurum.Hazir || a.durumId === SandikDurum.Sevkedildi)
      .reduce((t, a) => t + a.sayi, 0);
    return hazirlikYuzdesi(hazir, this.akisToplam());
  });

  /**
   * Depo yeri belli (Belirsiz hariç) sandıklar, çoktan aza; başlıktaki toplam bu satırların toplamıdır. Her deponun
   * rengi kimlik sırasındaki yerinden gelir: süzgeç ya da sıralama değişince renk başka depoya geçmez.
   */
  readonly depolar = computed(() => {
    const tumu = (this.ozet()?.depoDagilimlari ?? []).filter((d) => d.depoLokasyonId !== DepoLokasyon.Belirsiz);
    const renkSirasi = tumu.map((d) => d.depoLokasyonId).sort((a, b) => a - b);
    const satirlar = tumu
      .filter((d) => d.sandikSayisi > 0)
      .sort((a, b) => b.sandikSayisi - a.sandikSayisi);
    const enCok = satirlar[0]?.sandikSayisi ?? 0;
    return satirlar.map((d) => ({
      id: d.depoLokasyonId,
      renk: (renkSirasi.indexOf(d.depoLokasyonId) % DEPO_RENK_SAYISI) + 1,
      ad: d.depoLokasyonMetni,
      sayi: d.sandikSayisi,
      oran: enCok > 0 ? Math.max(4, Math.round((d.sandikSayisi / enCok) * 100)) : 0,
    }));
  });
  readonly depoToplam = computed(() => this.depolar().reduce((t, d) => t + d.sayi, 0));

  // ── Proje portföyü ──────────────────────────────────────────────────────────────────────────
  /**
   * Görünen her proje tipinin projeleri, panodaki etkin duruma göre (sunucu `projeTipiOzetleri`). Sunucu görünmeyen
   * tipi hiç göndermez; tipler numara sırasıyla çizilir.
   */
  readonly portfoy = computed(() => {
    const satirlar = (this.ozet()?.projeTipiOzetleri ?? [])
      .slice()
      .sort((a, b) => a.projeTipiId - b.projeTipiId)
      .map((o) => {
        const sayilar = {
          hazirlanan: o.hazirlananProje,
          tamamlanan: o.tamamlananProje,
          sevk: o.sevkEdilenProje + o.eksikSevkEdilenProje,
        };
        const toplam = o.toplamProje;
        return {
          tipId: o.projeTipiId,
          ad: this.t(`TIP.${o.projeTipiId}`),
          toplam,
          dilimler: PORTFOY_DILIMLERI.map((d) => ({
            ...d,
            sayi: sayilar[d.anahtar],
            pay: toplam > 0 ? Math.round((sayilar[d.anahtar] / toplam) * 1000) / 10 : 0,
          })),
        };
      });
    const toplam = satirlar.reduce((t, s) => t + s.toplam, 0);
    const sevkEdilen = satirlar.reduce((t, s) => t + s.dilimler[2].sayi, 0);
    return {
      satirlar,
      toplam,
      sevkEdilen,
      devamEden: satirlar.reduce((t, s) => t + s.dilimler[0].sayi + s.dilimler[1].sayi, 0),
      sevkYuzde: hazirlikYuzdesi(sevkEdilen, toplam),
    };
  });
  readonly portfoyAciklamasi = PORTFOY_DILIMLERI;

  // ── Yerleşim ────────────────────────────────────────────────────────────────────────────────
  readonly projeVerisiVar = computed(() => (this.genel()?.gorunenProjeTipleri.length ?? 0) > 0);
  readonly hicBolumYok = computed(() => {
    const g = this.genel();
    return !!g && !g.operasyon && !g.sevkTakvimi && !g.onaylar && !g.sonHareketler;
  });

  ngOnInit(): void {
    this.yukle();
  }

  yukle(): void {
    this.hata.set(false);
    this.yetkisiz.set(false);
    this.hataMetni.set('');
    this.genelYukleniyor.set(true);
    this.dashboard
      .genelBakis()
      .pipe(
        finalize(() => this.genelYukleniyor.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        if (!res.isSuccess || !res.value) {
          this.yetkisiz.set(res.statusCode === 403);
          this.hataMetni.set(res.error || this.t('HATA_METIN'));
          this.hata.set(true);
          this.ozetYukleniyor.set(false);
          return;
        }
        this.genel.set(res.value);
        if (res.value.gorunenProjeTipleri.length > 0) {
          this.ozetYukle();
        } else {
          this.ozetYukleniyor.set(false);
        }
      });
  }

  ozetYukle(): void {
    this.ozetYukleniyor.set(true);
    this.ozetHata.set('');
    this.dashboard
      .ozet()
      .pipe(
        finalize(() => this.ozetYukleniyor.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        if (res.isSuccess && res.value) this.ozet.set(res.value);
        else this.ozetHata.set(res.error || this.t('HATA_METIN'));
      });
  }
}
