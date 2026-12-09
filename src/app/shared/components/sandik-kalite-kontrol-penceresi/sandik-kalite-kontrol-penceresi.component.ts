import {
  ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, Injector, OnInit,
  afterNextRender, computed, inject, input, output, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, of, switchMap } from 'rxjs';
import {
  SandikDurum, SandikKaliteDurumu, SandikKaliteMaddeSonucu,
} from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { GridService } from '../../../core/services/grid.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TanimPenceresiDirective } from '../../directives/tanim-penceresi.directive';
import { ApiResult, onayaAlindi } from '../../models/common.model';
import {
  SANDIK_KALITE_GEREKCE_EN_FAZLA, sandikEksikMetni, sandikKaliteOnayMetni,
  sandikKaliteOnayiBekliyorMu, sandikTarihMetni,
} from '../../models/sandik-durum.model';
import {
  SANDIK_KALITE_3K_BAGLAMI, SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA, SandikKaliteBaglami,
  SandikKaliteBekleyenIstek, SandikKaliteKontrolDto, SandikKaliteMaddesiIsaretleDto,
  SandikKaliteMaddeSatiri, SandikKaliteTonu, sandikKaliteMaddeleriTamamMi, sandikKaliteMaddeOzeti,
  sandikKaliteMaddeSatirlari, sandikKaliteMaddeSonucGorunumu, sandikKaliteYazabilirMi,
} from '../../models/sandik-kalite-kontrol.model';
import { SandikDto, SandikKaliteOnaySonucDto } from '../../models/sandik.model';
import { TranslatePipe } from '../../pipes/translate.pipe';
import {
  KaliteMaddeTanimlariComponent,
} from '../kalite-madde-tanimlari/kalite-madde-tanimlari.component';
import { KaliteRozetiComponent } from '../kalite-rozeti/kalite-rozeti.component';
import {
  SandikKaliteGecmisiComponent,
} from '../sandik-kalite-gecmisi/sandik-kalite-gecmisi.component';

/**
 * Pencerede kontrol maddesi ya da madde listesi sunucuda değişti veya istek reddedildi. `onaylandi`
 * yalnız bu pencerede yeni verilen onayda true'dur (kart rozeti mühür animasyonuyla gelir).
 * `kontrol` sunucunun döndürdüğü güncel hâldir: onay durumu değişmediyse kart onunla yerinde
 * güncellenir; ret, "Onayı tamamla" ya da madde listesi değişikliğinde null'dır (liste yenilenmeli;
 * madde listesi bütün kartların "x/N" paydasını değiştirir).
 */
export interface KaliteKontrolSonucu {
  sandikId: number;
  onaylandi: boolean;
  kontrol: Pick<
    SandikKaliteKontrolDto,
    'uygunSayisi' | 'uygunsuzSayisi' | 'kaliteDurumu' | 'gecerliOnayVar' | 'toplamMadde'
  > | null;
}

/** Başlıktaki durum çipinin tonu. */
type DurumTonu = 'basari' | 'uyari' | 'bilgi' | 'notr';

/** Karar alanındaki salt okunur hazırlık göstergesi (veriden hesaplanır; onay kutusu değildir). */
interface HazirlikGostergesi {
  anahtar: 'kapali' | 'eksik';
  ton: 'tamam' | 'uyari' | 'eksik';
  ikon: string;
  metin: string;
}

/** Madde satırı + şablonun öğe kimlikleri (etiket, açıklama ve ek bilgi bağları). */
interface MaddeGorunumu extends SandikKaliteMaddeSatiri {
  kimlik: string;
  /** Seçeneklerin aria-describedby değeri: varsa açıklama, "işaretleyen · tarih" / ipucu, kilit nedeni. */
  tanimlayanlar: string;
  /** Sonucun ekrandaki adı ve tonu (hap ve kenar rengi). */
  sonucAnahtari: string;
  ton: SandikKaliteTonu;
  /** "Uygun" seçeneği tıklanamaz: izin yok, istek/soru sürüyor ya da seçenek kilitli. */
  uygunKapali: boolean;
  /** "Uygun değil" seçeneği tıklanamaz (aynı nedenler). */
  uygunDegilKapali: boolean;
  /** "Sonucu kaldır" tıklanamaz: izin yok ya da istek/soru sürüyor (sevkli sandıkta da açıktır). */
  kaldirKapali: boolean;
  /** "Açıklamayı düzenle" gösterilir: Uygun değil madde, istek sürmüyor ve kalite onayı W. */
  aciklamaDuzenlenebilir: boolean;
  /** "Açıklamayı düzenle" tıklanamaz: istek/soru sürüyor ya da sevkli/kilitli sandık (yeni sonuç gibi). */
  aciklamaDuzenleKapali: boolean;
}

/** Madde listesinin yükleme durumu. */
type YuklemeDurumu = 'yukleniyor' | 'hata' | 'tamam';

const IKON_TAMAM = 'ri-checkbox-circle-fill';

/**
 * Sandığın kalite kontrol penceresi: kalite kararı (rozet ya da boş rozet yeri), hazırlık
 * göstergeleri, kontrol maddeleri ve onay geçmişi ({@link SandikKaliteGecmisiComponent}).
 * Tekil kalite onayı burada maddelerle verilir (C-21): her madde "Uygun" ya da "Uygun değil" sonucu
 * alır; bütün aktif maddeler Uygun olunca sandık onaylı olur. "Uygun değil" uygunsuzluk açıklaması
 * ister (en fazla 500 karakter) ve sandığı Düzeltme Bekliyor yapar; onaylı sandıkta onayı düşürür
 * (ayrı gerekçe sorulmaz, uyarı yazılır). Uygun değil maddenin açıklaması "Açıklamayı düzenle" ile
 * değiştirilir (aynı uç, `sonuc: 2` + yeni açıklama; sunucu eski kaydı "Sonuç değişti" iziyle kapatır;
 * metin aynıysa istek gitmez; sevkli/kilitli sandıkta kapalı). Onaylı sandıkta sonucu kaldırmak onayı
 * kaldırır (gerekçe sorulur). Toplu onay sandık listesindedir.
 *
 * - Madde listesi parametriktir (ortak liste, sayısı değişir): "x/N" paydası yanıttaki
 *   `toplamMadde`; pay Uygun sayısıdır. Onaylı sandık sonradan eklenen madde yüzünden N'den az
 *   Uygunla da onaylı kalır; yeni maddeye Uygun verilebilir, onay değişmez.
 * - "Maddeleri düzenle" (sandik-kalite-maddeleri W): madde listesinin yerine tanım düzenleyicisi
 *   ({@link KaliteMaddeTanimlariComponent}) gelir, sonuç seçenekleri gizlenir. Moddan çıkınca (ya da
 *   pencere kapanınca) liste değiştiyse kontrol listesi yeniden yüklenir ve kartlar yenilenir.
 * - "Onayı tamamla": onaysız sandıkta bütün aktif maddeler Uygun ve Uygun değil madde yok (madde
 *   kaldırıldıktan sonra olur), sandık Kapandı, kilitli değil ve kalite onayı W ise
 *   `POST kalite-onayla`. Uygun değil madde varken düğme gösterilmez (sunucu da reddeder).
 *
 * - Maddeler açılışta `GET kalite-kontrol` ile gelir; her seçenek `POST kalite-maddesi` çağırır ve
 *   liste yanıttaki güncel hâlle yenilenir. Sonuç vermek sandik-kalite-onayi W ister (sunucuyla aynı
 *   izin); izin yoksa seçenekler salt okunurdur.
 * - Kapalı seçenekler yalnız boşuna istek atılmasın diyedir (karar sunucunun): sandık Kapandı
 *   değilken listeyi tamamlayacak "Uygun", sevkli ya da kilitli sandıkta yeni sonuç. Kaldırma açıktır.
 * - 202: yetkili onayına gönderildi; seçenekler değişmez, liste yenilenmez. Ret (400, 404, 409):
 *   mesaj ve güncel durum. Ağ hatası: yalnız mesaj.
 * - Geçmiş bölümünün görünürlüğü ekranın rota iznine bağlı olduğu için girdidir.
 * - Bağlam (`baglam`, {@link SandikKaliteBaglami}): 3K sandık listesi `api/sandik` uçlarını ve
 *   sandik-kalite-onayi W'yi kullanır (varsayılan). Grid sandık görünümü (C-23) aynı pencereyi
 *   `api/grid/{projeId}/sandiklar/{sandikId}` uçlarıyla açar; yazma sandığı Grid'in
 *   kapatmasını (`gridKapattiMi`), tipin Grid R'sini ve grid-sandik-kalite-onayi W'yi ister.
 *   Grid'in kapatmadığı sandıkta pencere salt okunurdur ve nedeni yazar (onay 3K sandık
 *   listesinden verilir). Madde listesini düzenleme 3K sandık yönetiminin işidir; Grid
 *   bağlamında gösterilmez.
 * - Gerekçe sorusu açıkken ve istek sürerken pencere kapatılamaz (Esc, ×, Kapat, arka plan) ve
 *   seçenekler kilitlidir.
 *
 * Klavye: açılışta odak kapat düğmesine gelir; Tab pencere içinde döner, Esc kapatmayı ister,
 * kapanınca odak pencereyi açan düğmeye döner ({@link TanimPenceresiDirective}). İstek sürerken
 * kilitlenen seçenek odağı kaybederse yanıt gelince odak aynı maddenin seçili seçeneğine (o da
 * kapalıysa karar başlığına) döner.
 */
@Component({
  selector: 'app-sandik-kalite-kontrol-penceresi',
  standalone: true,
  imports: [
    TranslatePipe, TanimPenceresiDirective, KaliteRozetiComponent, SandikKaliteGecmisiComponent,
    KaliteMaddeTanimlariComponent,
  ],
  templateUrl: './sandik-kalite-kontrol-penceresi.component.html',
  styleUrl: './sandik-kalite-kontrol-penceresi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandikKaliteKontrolPenceresiComponent implements OnInit {
  readonly sandik = input.required<SandikDto>();
  /** Kilitli (sevkli, sahaya aktarılmış…) sandıkta yeni sonuç verilmez; kaldırma açık. */
  readonly kilitli = input(false);
  /** Karttaki durum etiketi (ör. "KAPANDI", "SAHAYA AKTARILDI"). */
  readonly durumEtiketi = input('');
  readonly gecmisGorunur = input(false);
  /** Çağrılan uçlar ve yazma izni: 3K (varsayılan) ya da Grid (proje + tipin Grid menü kodu). */
  readonly baglam = input<SandikKaliteBaglami>(SANDIK_KALITE_3K_BAGLAMI);
  readonly kapat = output<void>();
  readonly guncellendi = output<KaliteKontrolSonucu>();

  private readonly sandikService = inject(SandikService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly ts = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly gridService = inject(GridService);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.SANDIK;
  /** Şablonda sonuç karşılaştırması (enum adı ekranda gösterilmez). */
  readonly sonucTuru = SandikKaliteMaddeSonucu;

  private readonly gecmisBileseni = viewChild(SandikKaliteGecmisiComponent);
  private readonly tanimBileseni = viewChild(KaliteMaddeTanimlariComponent);
  private readonly kapatDugmesi = viewChild.required<ElementRef<HTMLButtonElement>>('kapatDugmesi');
  private readonly pencere = viewChild.required<ElementRef<HTMLElement>>('pencere');
  private readonly kararBasligiOgesi = viewChild.required<ElementRef<HTMLElement>>('kararBasligiOgesi');
  /** Madde listesi yükleme isteği; yeni istek eskisinin yanıtını bekletmez (switchMap). */
  private readonly yuklemeIstegi = new Subject<number>();
  /** Pencere kaldırıldı (soru açıkken sayfa değişti): yanıt gelen soruda istek atılmaz. */
  private yokEdildi = false;
  /** Düzenleme modunda madde listesi sunucuda değişti; moddan çıkınca ya da kapanınca yenilenir. */
  private tanimlarDegisti = false;

  /** Sonuç verme ve onaylama: komutun sunucudaki izni ({@link sandikKaliteYazabilirMi}). */
  readonly kaliteYazabilir = computed(() =>
    sandikKaliteYazabilirMi(this.baglam(), this.sandik(), this.permissions));
  /** Grid bağlamında sandığı Grid kapatmadı: komutlar 409 verir, pencere salt okunur. */
  readonly gridKapatmadi = computed(() =>
    this.baglam().tur === 'grid' && this.sandik().gridKapattiMi !== true);
  /** Madde listesini yönetme (sunucunun tanım komutlarındaki izinle aynı); yalnız 3K bağlamında. */
  readonly maddeYonetebilir = computed(() =>
    this.baglam().tur === '3k' && this.permissions.canWrite(this.izin.KALITE_MADDELERI));
  /** "Maddeleri düzenle" modu: sonuç seçenekleri yerine tanım düzenleyicisi. */
  readonly duzenleme = signal(false);
  /** Sunucudan gelen madde listesi ve onay hâli; yüklenene kadar null. */
  readonly kontrol = signal<SandikKaliteKontrolDto | null>(null);
  readonly yukleme = signal<YuklemeDurumu>('yukleniyor');
  /** Süren madde isteği; seçenekler kilitlenir, çift tıklama ikinci istek atmaz. */
  readonly islem = signal<SandikKaliteBekleyenIstek | null>(null);
  /** "Onayı tamamla" isteği sürüyor. */
  readonly tamamlaniyor = signal(false);
  /** Üstte gerekçe sorusu açık: pencere kapatılamaz, işlem başlamaz. */
  readonly soruluyor = signal(false);
  /** Onay bu pencerede verildi: büyük rozet mühür animasyonuyla gelir. */
  readonly damga = signal(false);
  /** Salt görüntüleyen (kalite W yok) için geçmiş açık gelir; onaycıda daraltılmış (ngOnInit). */
  readonly gecmisAcik = signal(false);

  readonly calisiyor = computed(() => this.islem() !== null || this.tamamlaniyor());
  /**
   * İstek sürüyor ya da soru açık (düzenleyicide de): kapatma (Esc, ×, Kapat, arka plan), moddan
   * çıkış ve seçenekler kilitli.
   */
  readonly mesgul = computed(() =>
    this.calisiyor() || this.soruluyor() || (this.tanimBileseni()?.mesgul() ?? false));
  readonly kutularKilitli = computed(() => !this.kaliteYazabilir() || this.mesgul());

  /** Madde listesi yüklendiyse onun hâli, değilse kart verisi (liste yenilenince ikisi aynıdır). */
  readonly onayli = computed(() =>
    this.kontrol()?.gecerliOnayVar ?? this.sandik().kaliteOnayliMi === true);
  readonly sevkli = computed(() => {
    const s = this.sandik();
    return s.sahaUzerindenSevkEdildiMi === true || s.durumId === SandikDurum.Sevkedildi;
  });
  /** Sevkli ya da kilitli sandıkta yeni sonuç verilmez (sunucu sevkliye 400 verir). */
  readonly yeniIsaretKapali = computed(() => this.kilitli() || this.sevkli());

  readonly maddeler = computed<MaddeGorunumu[]>(() => {
    const k = this.kontrol();
    if (!k) return [];
    const kilitli = this.kutularKilitli();
    const yazabilir = this.kaliteYazabilir();
    const kilitAciklamasi = this.kilitAciklamasiKimligi();
    return sandikKaliteMaddeSatirlari(k, {
      sandikKapandi: this.sandik().durumId === SandikDurum.Hazir,
      yeniIsaretKapali: this.yeniIsaretKapali(),
      bekleyen: this.islem(),
    }).map((m) => {
      const kimlik = `kk-madde-${m.tanimId}`;
      const ekBilgi = m.isaretBilgisi !== null || m.uygunKilidi === 'son-madde';
      // Yetki ya da sevk/kilit yüzünden kapalı seçenek, nedeni yazan öğeye bağlanır
      // (liste notu ya da karar alanı).
      const nedenBagli = kilitAciklamasi !== null && (!yazabilir || m.uygunDegilKilidi === 'sevkli');
      const gorunum = sandikKaliteMaddeSonucGorunumu(m.sonuc);
      return {
        ...m,
        kimlik,
        tanimlayanlar: [
          m.aciklama ? `${kimlik}-aciklama` : null,
          m.uygunsuzlukAciklamasi ? `${kimlik}-uygunsuzluk` : null,
          ekBilgi ? `${kimlik}-bilgi` : null,
          nedenBagli ? kilitAciklamasi : null,
        ].filter((parca): parca is string => parca !== null).join(' '),
        sonucAnahtari: gorunum.anahtar,
        ton: gorunum.ton,
        uygunKapali: kilitli || m.uygunKilidi !== null,
        uygunDegilKapali: kilitli || m.uygunDegilKilidi !== null,
        kaldirKapali: kilitli,
        aciklamaDuzenlenebilir: yazabilir && !m.bekliyor && m.sonuc === SandikKaliteMaddeSonucu.UygunDegil,
        aciklamaDuzenleKapali: kilitli || m.uygunDegilKilidi !== null,
      };
    });
  });
  /** Görünen sayaç ("Uygun 3/N") ve "2 madde uygun değil" çipi (ortak yardımcı). */
  private readonly maddeOzeti = computed(() => {
    const k = this.kontrol();
    return sandikKaliteMaddeOzeti(
      { uygunSayisi: k?.uygunSayisi ?? 0, uygunsuzSayisi: k?.uygunsuzSayisi ?? 0, toplamMadde: k?.toplamMadde ?? 0 },
      { uygun: this.t('MADDELER_SAYAC'), uygunsuz: this.t('MADDELER_UYGUNSUZ') });
  });
  readonly sayacMetni = computed(() => this.maddeOzeti().uygun);
  /** Sayacın ekran okuyucu metni ("Kalite kontrol: 3/N madde uygun"). */
  readonly sayacEtiketi = computed(() => {
    const k = this.kontrol();
    return this.maddeSayisiMetni(k?.uygunSayisi ?? 0, k?.toplamMadde ?? 0, k?.uygunsuzSayisi ?? 0);
  });
  /** "2 madde uygun değil" çipi; uygunsuz madde yoksa (ya da düzenleme modunda) null. */
  readonly uygunsuzMetni = computed(() => (this.duzenleme() ? null : this.maddeOzeti().uygunsuz));
  /**
   * Canlı bölge duyurusu: yalnız onay durumunu değiştirmeyen sonuçta yazılır. Onay verilir ya
   * da kalkarsa karar başlığı (aria-live) duyurur; sayaç ayrıca okunmaz (çift duyuru olmasın).
   */
  readonly sayacDuyurusu = signal('');
  /** Seçeneklerin neden kapalı olduğu: Grid kapatmadı, yetki yok ya da sevkli/kilitli sandık. */
  private readonly kutuKilidiNedeni = computed<
    'grid-kapatmadi' | 'yetki' | 'kilitli' | null
  >(() => {
    if (this.gridKapatmadi()) return 'grid-kapatmadi';
    if (!this.kaliteYazabilir()) return 'yetki';
    const maddeVar = (this.kontrol()?.maddeler.length ?? 0) > 0;
    return this.yeniIsaretKapali() && maddeVar ? 'kilitli' : null;
  });
  /** Karar alanı aynı nedeni yazıyor: liste notu tekrarlanmaz. */
  private readonly nedenKararAlaninda = computed(() =>
    this.kutuKilidiNedeni() !== null && this.kutuKilidiNedeni() === this.nedenTuru());
  /** Listenin üstündeki not (karar alanı aynı nedeni yazmıyorsa). */
  readonly listeNotu = computed(() => {
    const neden = this.kutuKilidiNedeni();
    if (!neden || this.nedenKararAlaninda()) return null;
    if (neden === 'grid-kapatmadi') return this.t('NEDEN_GRID_KAPATMADI');
    return this.t(neden === 'yetki' ? 'NOT_SALT_OKUNUR' : 'NOT_KILITLI');
  });
  /** Kapalı seçeneklerin nedenini yazan öğenin kimliği (aria-describedby); neden yoksa null. */
  private readonly kilitAciklamasiKimligi = computed(() => {
    if (!this.kutuKilidiNedeni()) return null;
    return this.nedenKararAlaninda() ? 'kalite-kontrol-neden' : 'kalite-kontrol-maddeler-not';
  });

  readonly altBaslik = computed(() => {
    const no = (this.sandik().sandikNo ?? '').trim();
    const ad = this.sandik().ad?.trim();
    const sandik = this.t('SANDIK').replace('{no}', no);
    return ad ? `${sandik} · ${ad}` : sandik;
  });

  readonly durumTonu = computed<DurumTonu>(() => {
    const s = this.sandik();
    if (s.sahayaAktarildiMi || this.sevkli()) return 'bilgi';
    if (s.durumId === SandikDurum.Hazir) return 'basari';
    if (s.durumId === SandikDurum.Hazirlaniyor) return 'uyari';
    return 'notr';
  });
  readonly kapanmaMetni = computed(() => sandikTarihMetni(this.sandik().kapanmaTarihi));
  readonly urunSayisiMetni = computed(() =>
    this.t('URUN_SAYISI').replace('{n}', String(this.sandik().urunSayisi ?? 0)));
  /** Eksik uyarısı (kartla aynı hesap: {@link sandikEksikMetni}), seçili dilde; eksik yoksa null. */
  readonly eksikMetni = computed(() => sandikEksikMetni(this.sandik(), {
    sablon: this.t('EKSIK_VAR'),
    yerel: this.ts.currentLang() === 'en' ? 'en-US' : 'tr-TR',
  }));

  /** Kart kuralı: kapalı, onaysız ve kilitli değil (sunucu kuralının aynası; karar sunucunun). */
  readonly onaylanabilir = computed(() => !this.kilitli() &&
    sandikKaliteOnayiBekliyorMu({ durumId: this.sandik().durumId, kaliteOnayliMi: this.onayli() }));

  /**
   * "Onayı tamamla": onaysız sandıkta bütün aktif maddeler Uygun ve Uygun değil madde yok (ör. eksik
   * madde listeden kaldırıldı), sandık Kapandı, kilitli değil ve kalite onayı W (sunucunun
   * `kalite-onayla` izni).
   */
  readonly onayiTamamlanabilir = computed(() => {
    const k = this.kontrol();
    return !!k && !this.duzenleme() && sandikKaliteMaddeleriTamamMi(k) && this.onaylanabilir() &&
      this.kaliteYazabilir();
  });

  /**
   * Sunucunun kalite durumu: madde listesi yüklendiyse onun hâli, değilse kart verisi. Düzeltme
   * Bekliyor yalnız Kapandı sandıkta olur (açık sandıkta uygunsuz madde durum üretmez).
   */
  readonly kaliteDurumu = computed<SandikKaliteDurumu | null>(() => {
    const k = this.kontrol();
    return k ? k.kaliteDurumu : this.sandik().kaliteDurumu ?? null;
  });
  readonly duzeltmeBekliyor = computed(() =>
    !this.onayli() && this.kaliteDurumu() === SandikKaliteDurumu.DuzeltmeBekliyor);

  /** Karar alanının başlığı. */
  readonly kararBasligi = computed(() => {
    if (this.onayli()) return this.t('ONAYLI');
    if (this.duzeltmeBekliyor()) return this.t('DUZELTME_BEKLIYOR');
    return this.t(this.onaylanabilir() ? 'ONAY_BEKLIYOR' : 'ONAYLANAMAZ');
  });
  readonly onaylayan = computed(() =>
    (this.onayli() ? this.sandik().kaliteOnaylayanAdi?.trim() || null : null));
  readonly onayTarihi = computed(() =>
    (this.onayli() ? sandikTarihMetni(this.sandik().kaliteOnayTarihi) : null));
  readonly rozetEtiketi = computed(() => sandikKaliteOnayMetni(this.sandik()));
  /** Onay verilemiyorsa nedeni; onaylı ya da onaylanabilir ve yetkiliyse null. */
  private readonly nedenTuru = computed<
    'grid-kapatmadi' | 'kilitli' | 'kapali-degil' | 'duzeltme' | 'yetki' | null
  >(() => {
    if (this.onayli()) return null;
    if (this.gridKapatmadi()) return 'grid-kapatmadi';
    if (this.kilitli()) return 'kilitli';
    if (!this.onaylanabilir()) return 'kapali-degil';
    if (this.duzeltmeBekliyor()) return 'duzeltme';
    return this.kaliteYazabilir() ? null : 'yetki';
  });
  readonly nedenMetni = computed(() => {
    const tur = this.nedenTuru();
    if (!tur) return null;
    if (tur === 'grid-kapatmadi') return this.t('NEDEN_GRID_KAPATMADI');
    if (tur === 'kilitli') return this.t('NEDEN_KILITLI');
    if (tur === 'duzeltme') {
      const n = this.kontrol()?.uygunsuzSayisi ?? this.sandik().kaliteUygunsuzSayisi ?? 0;
      return this.t('NEDEN_DUZELTME').replace('{n}', String(n));
    }
    return this.t(tur === 'yetki' ? 'NEDEN_YETKI' : 'NEDEN_KAPALI_DEGIL');
  });

  readonly hazirlik = computed<HazirlikGostergesi[]>(() => {
    const eksik = this.eksikMetni();
    return [
      this.kapaliGostergesi(this.sandik()),
      eksik
        ? { anahtar: 'eksik', ton: 'uyari', ikon: 'ri-error-warning-fill', metin: eksik }
        : { anahtar: 'eksik', ton: 'tamam', ikon: IKON_TAMAM, metin: this.t('EKSIK_YOK') },
    ];
  });

  constructor() {
    afterNextRender(() => this.kapatDugmesi().nativeElement.focus());
    this.destroyRef.onDestroy(() => (this.yokEdildi = true));
    this.yuklemeIstegi.pipe(
      switchMap((sandikId) => {
        this.yukleme.set('yukleniyor');
        // Ağ hatası akışı bitirmesin: "Tekrar dene" yeniden istek atabilsin.
        return this.kontrolIstegi(sandikId).pipe(
          catchError(() => of<ApiResult<SandikKaliteKontrolDto>>({ isSuccess: false })));
      }),
      takeUntilDestroyed(),
    ).subscribe({
      next: (res) => {
        if (res.isSuccess && res.value) {
          this.kontrol.set(res.value);
          this.yukleme.set('tamam');
        } else {
          this.yukleme.set(this.kontrol() ? 'tamam' : 'hata');
          if (!this.kontrol()) this.toast.error(res.error ?? this.t('MADDELER_YUKLENEMEDI'));
        }
      },
    });
  }

  ngOnInit(): void {
    // Girdiler (sandık, bağlam) burada hazır: yazma izni bağlama ve sandığa göre hesaplanır.
    this.gecmisAcik.set(!this.kaliteYazabilir());
    this.maddeleriYukle();
  }

  t(anahtar: string): string {
    return this.ts.translate(`KALITE_KONTROL.${anahtar}`);
  }

  maddeleriYukle(): void {
    this.yuklemeIstegi.next(this.sandik().id);
  }

  gecmisiAcKapat(): void {
    this.gecmisAcik.update((acik) => !acik);
  }

  /**
   * Maddeye sonuç verir (`null` sonucu kaldırır). Seçenekler sunucunun hâlini gösterir: istek sürerken
   * hedef sonuç, yanıt gelince sunucunun döndürdüğü hâl yazılır. Seçili seçeneğe yeniden tıklamak
   * bir şey yapmaz.
   * - Uygun değil: uygunsuzluk açıklaması sorulur (zorunlu, en fazla 500); onaylı sandıkta onayın
   *   düşeceği yazılır, ayrı gerekçe sorulmaz (sunucu gerekçeyi açıklamadan üretir).
   * - Kaldırma: onaylı sandıkta onayı da kaldırır; gerekçe sorulur.
   */
  async sonucSec(madde: MaddeGorunumu, sonuc: SandikKaliteMaddeSonucu | null): Promise<void> {
    if (!this.kaliteYazabilir() || this.mesgul() || this.duzenleme() || madde.sonuc === sonuc) return;
    if (sonuc === SandikKaliteMaddeSonucu.Uygun && madde.uygunKilidi !== null) return;
    if (sonuc === SandikKaliteMaddeSonucu.UygunDegil && madde.uygunDegilKilidi !== null) return;

    let gerekce: string | null = null;
    let uygunsuzluk: string | null = null;
    if (sonuc === SandikKaliteMaddeSonucu.UygunDegil) {
      uygunsuzluk = await this.uygunsuzlukAciklamasiIste(madde);
      if (uygunsuzluk === null || this.yokEdildi || this.mesgul()) return;
    } else if (sonuc === null && this.onayli()) {
      gerekce = await this.kaldirmaGerekcesiIste(madde);
      if (gerekce === null || this.yokEdildi || this.mesgul()) return;
    }

    this.sonucuGonder(madde, sonuc, uygunsuzluk, gerekce);
  }

  /**
   * "Açıklamayı düzenle": Uygun değil maddenin açıklaması mevcut metinle açılan soruda değiştirilir ve aynı uca
   * `sonuc: 2` + yeni açıklama gönderilir (sunucu eski kaydı "Sonuç değişti" iziyle kapatır, yenisini açar).
   * Metin değişmediyse istek gitmez. Sevkli ya da kilitli sandıkta kapalıdır (yeni sonuç gibi; sunucu sevkliye
   * 400 verir).
   */
  async aciklamayiDuzenle(madde: MaddeGorunumu): Promise<void> {
    if (!this.kaliteYazabilir() || this.mesgul() || this.duzenleme()) return;
    if (madde.sonuc !== SandikKaliteMaddeSonucu.UygunDegil || madde.uygunDegilKilidi !== null) return;
    const mevcut = madde.uygunsuzlukAciklamasi ?? '';
    const yeni = await this.uygunsuzlukAciklamasiIste(madde, mevcut);
    if (yeni === null || this.yokEdildi || this.mesgul()) return;
    if (yeni === mevcut.trim()) return;
    this.sonucuGonder(madde, SandikKaliteMaddeSonucu.UygunDegil, yeni, null);
  }

  /** `POST kalite-maddesi`: seçenekler istek sürerken hedef sonucu, yanıtta sunucunun hâlini gösterir. */
  private sonucuGonder(
    madde: MaddeGorunumu, sonuc: SandikKaliteMaddeSonucu | null, uygunsuzluk: string | null,
    gerekce: string | null,
  ): void {
    const sandik = this.sandik();
    this.islem.set({ maddeTanimId: madde.tanimId, sonuc, uygunsuzlukAciklamasi: uygunsuzluk });
    const onceOnayli = this.onayli();
    this.isaretIstegi({
      sandikId: sandik.id,
      maddeTanimId: madde.tanimId,
      sonuc,
      ...(uygunsuzluk !== null ? { uygunsuzlukAciklamasi: uygunsuzluk } : {}),
      ...(gerekce ? { gerekce } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.islem.set(null);
        this.odagiKoru(madde.tanimId);
        if (!res.isSuccess) {
          this.toast.error(res.error ?? this.t('ISARET_HATA'));
          this.maddeleriYukle();
          this.guncelDurumuIste(sandik.id);
          return;
        }
        if (onayaAlindi(res)) {
          this.toast.info(this.t('ISARET_ONAYA_GONDERILDI').replace('{no}', sandik.sandikNo));
          return;
        }
        if (res.value) this.kontrol.set(res.value);
        else this.maddeleriYukle();
        const simdiOnayli = res.value?.gecerliOnayVar ?? onceOnayli;
        const yeniOnay = !onceOnayli && simdiOnayli;
        if (yeniOnay) {
          this.damga.set(true);
          this.toast.success(this.t('ONAYLANDI_MESAJ').replace('{no}', sandik.sandikNo));
        } else if (onceOnayli && !simdiOnayli) {
          this.damga.set(false);
          this.toast.success(this.t('ONAY_KALDIRILDI_MESAJ').replace('{no}', sandik.sandikNo));
        }
        if (onceOnayli !== simdiOnayli) {
          this.gecmisBileseni()?.yenile();
          this.sayacDuyurusu.set('');
        } else if (res.value) {
          this.sayacDuyurusu.set(this.maddeSayisiMetni(
            res.value.uygunSayisi, res.value.toplamMadde, res.value.uygunsuzSayisi));
        }
        const guncel = res.value
          ? {
            uygunSayisi: res.value.uygunSayisi,
            uygunsuzSayisi: res.value.uygunsuzSayisi,
            kaliteDurumu: res.value.kaliteDurumu,
            gecerliOnayVar: res.value.gecerliOnayVar,
            toplamMadde: res.value.toplamMadde,
          }
          : null;
        this.guncellendi.emit({ sandikId: sandik.id, onaylandi: yeniOnay, kontrol: guncel });
      },
      error: () => {
        this.islem.set(null);
        this.odagiKoru(madde.tanimId);
        this.toast.error(this.t('ISARET_ILETISIM'));
      },
    });
  }

  /**
   * "Onayı tamamla": `POST kalite-onayla` (eksik aktif maddeleri de işaretler). Başarıda maddeler
   * yeniden yüklenir, rozet mühürle gelir ve liste yenilenir (onaylandi: true).
   */
  onayiTamamla(): void {
    if (this.mesgul() || !this.onayiTamamlanabilir()) return;
    const sandik = this.sandik();
    this.tamamlaniyor.set(true);
    this.onaylaIstegi(sandik.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.tamamlaniyor.set(false);
        // Başarıda düğme kalkar: odak sonucu yazan karar başlığına; aksi hâlde kaybolduysa oraya.
        this.kararaOdaklan(res.isSuccess && !onayaAlindi(res));
        if (!res.isSuccess) {
          this.toast.error(res.error ?? this.t('ONAY_HATA'));
          this.maddeleriYukle();
          this.guncelDurumuIste(sandik.id);
          return;
        }
        if (onayaAlindi(res)) {
          this.toast.info(this.t('ONAY_ONAYA_GONDERILDI').replace('{no}', sandik.sandikNo));
          return;
        }
        this.damga.set(true);
        this.sayacDuyurusu.set('');
        this.toast.success(this.t('ONAYLANDI_MESAJ').replace('{no}', sandik.sandikNo));
        this.maddeleriYukle();
        this.gecmisBileseni()?.yenile();
        this.guncellendi.emit({ sandikId: sandik.id, onaylandi: true, kontrol: null });
      },
      error: () => {
        this.tamamlaniyor.set(false);
        this.kararaOdaklan(false);
        this.toast.error(this.t('ONAY_ILETISIM'));
      },
    });
  }

  /** "Maddeleri düzenle" moduna geçer (yalnız madde yönetme izniyle). */
  duzenlemeyiAc(): void {
    if (this.mesgul() || !this.maddeYonetebilir()) return;
    this.duzenleme.set(true);
  }

  /**
   * Moddan çıkar: açık formda kaydedilmemiş değişiklik varsa sorar. Liste değiştiyse kontrol
   * listesi yeniden yüklenir ve kartlar yenilenir.
   */
  async duzenlemeyiBitir(): Promise<void> {
    if (this.mesgul() || !this.duzenleme()) return;
    if (!(await this.taslakBirakilsinMi())) return;
    this.duzenleme.set(false);
    if (this.tanimlarDegistiyseBildir()) this.maddeleriYukle();
    afterNextRender(() => this.pencere().nativeElement
      .querySelector<HTMLElement>('.kk-duzenle')?.focus(), { injector: this.injector });
  }

  /** Düzenleyici sunucuda listeyi değiştirdi. */
  tanimlarGuncellendi(): void {
    this.tanimlarDegisti = true;
  }

  async kapatIste(): Promise<void> {
    if (this.mesgul()) return;
    if (this.duzenleme() && !(await this.taslakBirakilsinMi())) return;
    this.tanimlarDegistiyseBildir();
    this.kapat.emit();
  }

  /** Açık tanım formunda kaydedilmemiş değişiklik yoksa ya da bırakılması onaylanırsa true. */
  private async taslakBirakilsinMi(): Promise<boolean> {
    if (!this.tanimBileseni()?.taslakVar()) return true;
    this.soruluyor.set(true);
    try {
      const onay = await this.confirm.ask({
        title: this.ts.translate('KALITE_MADDELERI.KAYDEDILMEMIS_BASLIK'),
        message: this.ts.translate('KALITE_MADDELERI.KAYDEDILMEMIS_MESAJ'),
        confirmText: this.ts.translate('KALITE_MADDELERI.KAYDEDILMEMIS_DUGME'),
        cancelText: this.t('VAZGEC'),
        type: 'warning',
      });
      return onay && !this.yokEdildi;
    } finally {
      this.soruluyor.set(false);
    }
  }

  /** Madde listesi değiştiyse sandık listesine bildirir (bütün kartların paydası değişti). */
  private tanimlarDegistiyseBildir(): boolean {
    if (!this.tanimlarDegisti) return false;
    this.tanimlarDegisti = false;
    this.guncellendi.emit({ sandikId: this.sandik().id, onaylandi: false, kontrol: null });
    return true;
  }

  /**
   * "Uygun değil" için uygunsuzluk açıklaması sorulur (sunucu sınırıyla aynı: zorunlu, kırpılmış en
   * fazla 500; alan da 500 karakterle sınırlıdır). `mevcut` verilirse (açıklamayı düzenleme) alan o
   * metinle açılır. Sınırı aşan metin kaybolmaz: uyarıdan sonra soru aynı metinle yeniden açılır.
   * Onaylı sandıkta onayın düşeceği yazılır. Vazgeçilir ya da boşsa null.
   */
  private async uygunsuzlukAciklamasiIste(
    madde: SandikKaliteMaddeSatiri, mevcut?: string,
  ): Promise<string | null> {
    const sandik = this.sandik();
    const duzenleme = mevcut !== undefined;
    const onayliUyari = this.onayli()
      ? `<br><small class="text-danger">${duzMetin(this.t('UYGUNSUZ_SORU_ONAYLI'))}</small>`
      : '';
    let deger = mevcut ?? '';
    for (;;) {
      this.soruluyor.set(true);
      let aciklama: string | null;
      try {
        aciklama = await this.confirm.askWithReason({
          title: this.t(duzenleme ? 'ACIKLAMA_DUZENLE_BASLIK' : 'UYGUNSUZ_SORU_BASLIK'),
          message: this.t(duzenleme ? 'ACIKLAMA_DUZENLE_MESAJ' : 'UYGUNSUZ_SORU_MESAJ')
            .replace('{no}', `<strong>${duzMetin(sandik.sandikNo)}</strong>`)
            .replace('{madde}', `<strong>${duzMetin(`${madde.sira}. ${madde.baslik}`)}</strong>`) +
            onayliUyari,
          confirmText: this.t(duzenleme ? 'ACIKLAMA_DUZENLE_ONAY' : 'UYGUNSUZ_SORU_ONAY'),
          cancelText: this.t('VAZGEC'),
          type: this.onayli() ? 'danger' : 'warning',
          reason: {
            label: this.t('UYGUNSUZLUK_ACIKLAMASI'), hint: this.t('UYGUNSUZLUK_IPUCU'), value: deger,
            maxLength: SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA,
          },
        });
      } finally {
        this.soruluyor.set(false);
      }
      if (this.yokEdildi || aciklama === null) return null;
      if (!aciklama) {
        this.toast.error(this.t('UYGUNSUZLUK_ZORUNLU'));
        return null;
      }
      if (aciklama.length <= SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA) return aciklama;
      const sinir = String(SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA);
      this.toast.error(this.t('UYGUNSUZLUK_UZUN').replace('{n}', sinir));
      deger = aciklama;
    }
  }

  /**
   * Onaylı sandıkta sonucu kaldırmak onayı kaldırır: gerekçe sorulur (sunucu sınırıyla aynı).
   * Vazgeçilir ya da geçersizse null.
   */
  private async kaldirmaGerekcesiIste(madde: SandikKaliteMaddeSatiri): Promise<string | null> {
    const sandik = this.sandik();
    // Soru açıkken pencere kapatılamaz: kapanırsa yanıt yok edilmiş pencereye düşer, istek gitmez.
    this.soruluyor.set(true);
    let gerekce: string | null;
    try {
      gerekce = await this.confirm.askWithReason({
        title: this.t('KALDIR_SORU_BASLIK'),
        message: this.t('KALDIR_SORU_MESAJ')
          .replace('{no}', `<strong>${duzMetin(sandik.sandikNo)}</strong>`)
          .replace('{madde}', `<strong>${duzMetin(`${madde.sira}. ${madde.baslik}`)}</strong>`) +
          `<br><small class="text-muted">${duzMetin(sandikKaliteOnayMetni(sandik))}</small>`,
        confirmText: this.t('KALDIR_SORU_ONAY'),
        cancelText: this.t('VAZGEC'),
        type: 'warning',
        reason: { label: this.t('GEREKCE'), hint: this.t('GEREKCE_IPUCU') },
      });
    } finally {
      this.soruluyor.set(false);
    }
    if (this.yokEdildi || gerekce === null) return null;
    if (!gerekce) {
      this.toast.error(this.t('GEREKCE_ZORUNLU'));
      return null;
    }
    if (gerekce.length > SANDIK_KALITE_GEREKCE_EN_FAZLA) {
      const sinir = String(SANDIK_KALITE_GEREKCE_EN_FAZLA);
      this.toast.error(this.t('GEREKCE_UZUN').replace('{n}', sinir));
      return null;
    }
    return gerekce;
  }

  /**
   * İstek bitti: kilitlenen seçenek odağı kaybettiyse (ya da kaldırma düğmesi kalktıysa) odak aynı
   * maddenin seçili, yoksa ilk açık seçeneğine döner; hepsi kapalıysa (ör. onay sonrası) karar
   * başlığına taşınır (sonuç orada yazar).
   */
  private odagiKoru(maddeTanimId: number): void {
    afterNextRender(() => {
      const etkin = this.document.activeElement;
      const kayip = !etkin || etkin === this.document.body || !etkin.isConnected ||
        (etkin instanceof HTMLButtonElement && etkin.disabled);
      const pencere = this.pencere().nativeElement;
      if (!kayip || !pencere.isConnected) return;
      const secenekler = Array.from(pencere.querySelectorAll<HTMLButtonElement>(
        `[data-madde="${maddeTanimId}"] .kk-sonuc__secenek`)).filter((d) => !d.disabled);
      const hedef = secenekler.find((d) => d.getAttribute('aria-pressed') === 'true') ?? secenekler[0];
      if (hedef) hedef.focus();
      else this.kararBasligiOgesi().nativeElement.focus();
    }, { injector: this.injector });
  }

  private kapaliGostergesi(s: SandikDto): HazirlikGostergesi {
    if (this.sevkli()) {
      return { anahtar: 'kapali', ton: 'tamam', ikon: IKON_TAMAM, metin: this.t('SEVK_EDILDI') };
    }
    if (s.durumId === SandikDurum.Hazir) {
      return { anahtar: 'kapali', ton: 'tamam', ikon: IKON_TAMAM, metin: this.t('KAPALI') };
    }
    return {
      anahtar: 'kapali', ton: 'eksik', ikon: 'ri-close-circle-fill', metin: this.t('KAPALI_DEGIL'),
    };
  }

  /**
   * "Onayı tamamla" bitti: `zorla` (başarı, düğme kalkacak) ya da odak kaybolduysa odak karar
   * başlığına (sonuç orada yazar).
   */
  private kararaOdaklan(zorla: boolean): void {
    afterNextRender(() => {
      const etkin = this.document.activeElement;
      const yerinde = !!etkin && etkin !== this.document.body &&
        !(etkin as HTMLButtonElement).disabled && this.pencere().nativeElement.contains(etkin);
      if (!zorla && yerinde) return;
      this.kararBasligiOgesi().nativeElement.focus();
    }, { injector: this.injector });
  }

  /** "Kalite kontrol: 3/N madde uygun" (+ ". 1 madde uygun değil"). */
  private maddeSayisiMetni(n: number, toplam: number, uygunsuz: number): string {
    return sandikKaliteMaddeOzeti(
      { uygunSayisi: n, uygunsuzSayisi: uygunsuz, toplamMadde: toplam },
      { uygun: this.t('KART_ROZETI'), uygunsuz: this.t('MADDELER_UYGUNSUZ') }, '. ').metin;
  }

  // ===== Bağlamın uçları: 3K `api/sandik`, Grid `api/grid/{projeId}/sandiklar/{id}` (C-23) =====
  // Grid uçları yalnız Grid bağlamında çağrılır.

  private kontrolIstegi(sandikId: number): Observable<ApiResult<SandikKaliteKontrolDto>> {
    const baglam = this.baglam();
    return baglam.tur === 'grid'
      ? this.gridService.sandikKaliteKontrol(baglam.projeId, sandikId)
      : this.sandikService.kaliteKontrol(sandikId);
  }

  private isaretIstegi(
    dto: SandikKaliteMaddesiIsaretleDto,
  ): Observable<ApiResult<SandikKaliteKontrolDto>> {
    const baglam = this.baglam();
    if (baglam.tur === '3k') return this.sandikService.kaliteMaddesiIsaretle(dto);
    const { sandikId, ...govde } = dto;
    return this.gridService.sandikKaliteMaddesiIsaretle(baglam.projeId, sandikId, govde);
  }

  private onaylaIstegi(sandikId: number): Observable<ApiResult<SandikKaliteOnaySonucDto>> {
    const baglam = this.baglam();
    return baglam.tur === 'grid'
      ? this.gridService.sandikKaliteOnayla(baglam.projeId, sandikId)
      : this.sandikService.kaliteOnayla(sandikId);
  }

  /** Liste güncel durumla yenilenir; pencerede geçmiş yeniden yüklenir. */
  private guncelDurumuIste(sandikId: number): void {
    this.gecmisBileseni()?.yenile();
    this.guncellendi.emit({ sandikId, onaylandi: false, kontrol: null });
  }
}
