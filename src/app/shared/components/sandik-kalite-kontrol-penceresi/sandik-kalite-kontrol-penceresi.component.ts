import {
  ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, Injector, OnInit,
  afterNextRender, computed, inject, input, output, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { SandikDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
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
  SandikKaliteKontrolDto, SandikKaliteMaddeSatiri, sandikKaliteMaddeleriTamamMi,
  sandikKaliteMaddeSatirlari,
} from '../../models/sandik-kalite-kontrol.model';
import { SandikDto } from '../../models/sandik.model';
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
  kontrol: Pick<SandikKaliteKontrolDto, 'isaretliSayisi' | 'gecerliOnayVar' | 'toplamMadde'> | null;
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
  /** Kutunun aria-describedby değeri: varsa açıklama, "işaretleyen · tarih" / ipucu, kilit nedeni. */
  tanimlayanlar: string;
  /** Kutu tıklanamaz: izin yok, istek/soru sürüyor ya da madde kilitli. */
  kapali: boolean;
}

/** Madde listesinin yükleme durumu. */
type YuklemeDurumu = 'yukleniyor' | 'hata' | 'tamam';

const IKON_TAMAM = 'ri-checkbox-circle-fill';

/**
 * Sandığın kalite kontrol penceresi: kalite kararı (rozet ya da boş rozet yeri), hazırlık
 * göstergeleri, kontrol maddeleri ve onay geçmişi ({@link SandikKaliteGecmisiComponent}).
 * Tekil kalite onayı burada maddelerle verilir: son aktif madde işaretlenince sandık onaylı olur;
 * onaylı sandıkta bir maddenin işaretini kaldırmak onayı kaldırır (gerekçe sorulur). Toplu onay
 * sandık listesindedir.
 *
 * - Madde listesi parametriktir (ortak liste, sayısı değişir): "x/N" paydası yanıttaki
 *   `toplamMadde`. Onaylı sandık sonradan eklenen madde yüzünden N'den az işaretle de onaylı kalır;
 *   yeni madde işaretlenebilir, onay değişmez.
 * - "Maddeleri düzenle" (sandik-kalite-maddeleri W): madde listesinin yerine tanım düzenleyicisi
 *   ({@link KaliteMaddeTanimlariComponent}) gelir, işaret kutuları gizlenir. Moddan çıkınca (ya da
 *   pencere kapanınca) liste değiştiyse kontrol listesi yeniden yüklenir ve kartlar yenilenir.
 * - "Onayı tamamla": onaysız sandıkta bütün aktif maddeler işaretli (madde kaldırıldıktan sonra
 *   olur), sandık Kapandı, kilitli değil ve kalite onayı W ise `POST kalite-onayla`.
 *
 * - Maddeler açılışta `GET kalite-kontrol` ile gelir; her kutu `POST kalite-maddesi` çağırır ve
 *   liste yanıttaki güncel hâlle yenilenir. İşaretleme sandik-kalite-onayi W ister (sunucuyla aynı
 *   izin); izin yoksa kutular salt okunurdur.
 * - Kapalı kutular yalnız boşuna istek atılmasın diyedir (karar sunucunun): sandık Kapandı değilken
 *   beşi tamamlayacak madde, sevkli ya da kilitli sandıkta işaretsiz maddeler.
 * - 202: yetkili onayına gönderildi; kutular değişmez, liste yenilenmez. Ret (400, 404, 409):
 *   mesaj ve güncel durum. Ağ hatası: yalnız mesaj.
 * - Geçmiş bölümünün görünürlüğü ekranın rota iznine bağlı olduğu için girdidir.
 * - Gerekçe sorusu açıkken ve istek sürerken pencere kapatılamaz (Esc, ×, Kapat, arka plan) ve
 *   kutular kilitlidir.
 *
 * Klavye: açılışta odak kapat düğmesine gelir; Tab pencere içinde döner, Esc kapatmayı ister,
 * kapanınca odak pencereyi açan düğmeye döner ({@link TanimPenceresiDirective}). İstek sürerken
 * kilitlenen kutu odağı kaybederse yanıt gelince odak aynı kutuya (o da kapalıysa karar
 * başlığına) döner.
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
  /** Kilitli (sevkli, sahaya aktarılmış…) sandıkta yeni madde işaretlenmez; kaldırma açık. */
  readonly kilitli = input(false);
  /** Karttaki durum etiketi (ör. "KAPANDI", "SAHAYA AKTARILDI"). */
  readonly durumEtiketi = input('');
  readonly gecmisGorunur = input(false);
  readonly kapat = output<void>();
  readonly guncellendi = output<KaliteKontrolSonucu>();

  private readonly sandikService = inject(SandikService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly ts = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.SANDIK;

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

  readonly kaliteYazabilir = computed(() => this.permissions.canWrite(this.izin.KALITE_ONAYI));
  /** Madde listesini yönetme (sunucunun tanım komutlarındaki izinle aynı). */
  readonly maddeYonetebilir = computed(() => this.permissions.canWrite(this.izin.KALITE_MADDELERI));
  /** "Maddeleri düzenle" modu: işaret kutuları yerine tanım düzenleyicisi. */
  readonly duzenleme = signal(false);
  /** Sunucudan gelen madde listesi ve onay hâli; yüklenene kadar null. */
  readonly kontrol = signal<SandikKaliteKontrolDto | null>(null);
  readonly yukleme = signal<YuklemeDurumu>('yukleniyor');
  /** Süren madde isteği; kutular kilitlenir, çift tıklama ikinci istek atmaz. */
  readonly islem = signal<{ maddeTanimId: number; isaretli: boolean } | null>(null);
  /** "Onayı tamamla" isteği sürüyor. */
  readonly tamamlaniyor = signal(false);
  /** Üstte gerekçe sorusu açık: pencere kapatılamaz, işlem başlamaz. */
  readonly soruluyor = signal(false);
  /** Onay bu pencerede verildi: büyük rozet mühür animasyonuyla gelir. */
  readonly damga = signal(false);
  /** Salt görüntüleyen (kalite W yok) için geçmiş açık gelir; onaycıda daraltılmıştır. */
  readonly gecmisAcik = signal(!this.kaliteYazabilir());

  readonly calisiyor = computed(() => this.islem() !== null || this.tamamlaniyor());
  /**
   * İstek sürüyor ya da soru açık (düzenleyicide de): kapatma (Esc, ×, Kapat, arka plan), moddan
   * çıkış ve kutular kilitli.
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
  /** Sevkli ya da kilitli sandıkta yeni işaret konmaz (sunucu sevkliye 400 verir). */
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
      const ekBilgi = m.isaretBilgisi !== null || m.kilit === 'son-madde';
      // Yetki ya da sevk/kilit yüzünden kapalı kutu, nedeni yazan öğeye bağlanır
      // (liste notu ya da karar alanı).
      const nedenBagli = kilitAciklamasi !== null && (!yazabilir || m.kilit === 'sevkli');
      return {
        ...m,
        kimlik,
        tanimlayanlar: [
          m.aciklama ? `${kimlik}-aciklama` : null,
          ekBilgi ? `${kimlik}-bilgi` : null,
          nedenBagli ? kilitAciklamasi : null,
        ].filter((parca): parca is string => parca !== null).join(' '),
        kapali: kilitli || m.kilit !== null,
      };
    });
  });
  /** Görünen sayaç ("3/N"). */
  readonly sayacMetni = computed(() => this.t('MADDELER_SAYAC')
    .replace('{n}', String(this.kontrol()?.isaretliSayisi ?? 0))
    .replace('{toplam}', String(this.kontrol()?.toplamMadde ?? 0)));
  /** Sayacın ekran okuyucu metni ("Kalite kontrol: 3/N madde"). */
  readonly sayacEtiketi = computed(() => {
    const k = this.kontrol();
    return this.maddeSayisiMetni(k?.isaretliSayisi ?? 0, k?.toplamMadde ?? 0);
  });
  /**
   * Canlı bölge duyurusu: yalnız onay durumunu değiştirmeyen işaretlemede yazılır. Onay verilir ya
   * da kalkarsa karar başlığı (aria-live) duyurur; sayaç ayrıca okunmaz (çift duyuru olmasın).
   */
  readonly sayacDuyurusu = signal('');
  /** İşaretsiz kutuların neden kapalı olduğu: yetki yok ya da sevkli/kilitli sandık. */
  private readonly kutuKilidiNedeni = computed<'yetki' | 'kilitli' | null>(() => {
    if (!this.kaliteYazabilir()) return 'yetki';
    const isaretsizVar = this.kontrol()?.maddeler.some((m) => !m.isaretli) ?? false;
    return this.yeniIsaretKapali() && isaretsizVar ? 'kilitli' : null;
  });
  /** Karar alanı aynı nedeni yazıyor: liste notu tekrarlanmaz. */
  private readonly nedenKararAlaninda = computed(() =>
    this.kutuKilidiNedeni() !== null && this.kutuKilidiNedeni() === this.nedenTuru());
  /** Listenin üstündeki not (karar alanı aynı nedeni yazmıyorsa). */
  readonly listeNotu = computed(() => {
    const neden = this.kutuKilidiNedeni();
    if (!neden || this.nedenKararAlaninda()) return null;
    return this.t(neden === 'yetki' ? 'NOT_SALT_OKUNUR' : 'NOT_KILITLI');
  });
  /** Kapalı kutuların nedenini yazan öğenin kimliği (aria-describedby); neden yoksa null. */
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
   * "Onayı tamamla": onaysız sandıkta bütün aktif maddeler işaretli (ör. eksik madde listeden
   * kaldırıldı), sandık Kapandı, kilitli değil ve kalite onayı W (sunucunun `kalite-onayla` izni).
   */
  readonly onayiTamamlanabilir = computed(() => {
    const k = this.kontrol();
    return !!k && !this.duzenleme() && sandikKaliteMaddeleriTamamMi(k) && this.onaylanabilir() &&
      this.kaliteYazabilir();
  });

  /** Karar alanının başlığı. */
  readonly kararBasligi = computed(() =>
    this.t(this.onayli() ? 'ONAYLI' : this.onaylanabilir() ? 'ONAY_BEKLIYOR' : 'ONAYLANAMAZ'));
  readonly onaylayan = computed(() =>
    (this.onayli() ? this.sandik().kaliteOnaylayanAdi?.trim() || null : null));
  readonly onayTarihi = computed(() =>
    (this.onayli() ? sandikTarihMetni(this.sandik().kaliteOnayTarihi) : null));
  readonly rozetEtiketi = computed(() => sandikKaliteOnayMetni(this.sandik()));
  /** Onay verilemiyorsa nedeni; onaylı ya da onaylanabilir ve yetkiliyse null. */
  private readonly nedenTuru = computed<'kilitli' | 'kapali-degil' | 'yetki' | null>(() => {
    if (this.onayli()) return null;
    if (this.kilitli()) return 'kilitli';
    if (!this.onaylanabilir()) return 'kapali-degil';
    return this.kaliteYazabilir() ? null : 'yetki';
  });
  readonly nedenMetni = computed(() => {
    const tur = this.nedenTuru();
    if (!tur) return null;
    if (tur === 'kilitli') return this.t('NEDEN_KILITLI');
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
        return this.sandikService.kaliteKontrol(sandikId).pipe(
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
   * Kutu değişti. Kutu sunucunun hâlini gösterir: tıklamayla değişen DOM hemen eski hâline alınır,
   * istek sürerken hedef hâl gösterilir, yanıt gelince sunucunun döndürdüğü hâl yazılır.
   */
  async maddeDegisti(madde: SandikKaliteMaddeSatiri, olay: Event): Promise<void> {
    const kutu = olay.target as HTMLInputElement;
    const isaretli = kutu.checked;
    kutu.checked = madde.isaretli;
    if (!this.kaliteYazabilir() || this.mesgul() || isaretli === madde.isaretli) return;
    if (this.duzenleme() || (isaretli && madde.kilit !== null)) return;

    let gerekce: string | null = null;
    if (!isaretli && this.onayli()) {
      gerekce = await this.kaldirmaGerekcesiIste(madde);
      if (gerekce === null || this.yokEdildi || this.mesgul()) return;
    }

    const sandik = this.sandik();
    this.islem.set({ maddeTanimId: madde.tanimId, isaretli });
    const onceOnayli = this.onayli();
    this.sandikService.kaliteMaddesiIsaretle({
      sandikId: sandik.id, maddeTanimId: madde.tanimId, isaretli, ...(gerekce ? { gerekce } : {}),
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
          this.sayacDuyurusu.set(
            this.maddeSayisiMetni(res.value.isaretliSayisi, res.value.toplamMadde));
        }
        const guncel = res.value
          ? {
            isaretliSayisi: res.value.isaretliSayisi,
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
    this.sandikService.kaliteOnayla(sandik.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
   * Onaylı sandıkta işaret kaldırmak onayı kaldırır: gerekçe sorulur (sunucu sınırıyla aynı).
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
   * İstek bitti: kilitlenen kutu odağı kaybettiyse odak aynı kutuya döner; kutu kapalı kaldıysa
   * (ör. onay sonrası) karar başlığına taşınır (sonuç orada yazar).
   */
  private odagiKoru(maddeTanimId: number): void {
    afterNextRender(() => {
      const etkin = this.document.activeElement;
      const kayip = !etkin || etkin === this.document.body ||
        (etkin instanceof HTMLInputElement && etkin.disabled) ||
        (etkin instanceof HTMLButtonElement && etkin.disabled);
      const pencere = this.pencere().nativeElement;
      if (!kayip || !pencere.isConnected) return;
      const kutu = pencere.querySelector<HTMLInputElement>(`#kk-madde-${maddeTanimId}`);
      if (kutu && !kutu.disabled) kutu.focus();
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

  /** "Kalite kontrol: 3/N madde". */
  private maddeSayisiMetni(n: number, toplam: number): string {
    return this.t('KART_ROZETI').replace('{n}', String(n)).replace('{toplam}', String(toplam));
  }

  /** Liste güncel durumla yenilenir; pencerede geçmiş yeniden yüklenir. */
  private guncelDurumuIste(sandikId: number): void {
    this.gecmisBileseni()?.yenile();
    this.guncellendi.emit({ sandikId, onaylandi: false, kontrol: null });
  }
}
