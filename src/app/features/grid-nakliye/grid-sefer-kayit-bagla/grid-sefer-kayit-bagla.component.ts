import { DatePipe } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, map, switchMap } from 'rxjs';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import {
  GridSeferBaglanabilirSuzgeci,
  GridSeferDetayi,
  GridSeferDurum,
  GridSevkKaydi,
  PaginatedList,
  gridSeferMiktarMetni,
  gridSevkKaydiDurumEtiketi,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { sorunMetinleri } from '../ortak/arac-sofor-formlari';
import { GRID_SEFER_SINIRI } from '../ortak/grid-sefer-gorunumu';
import { ARAMA_GECIKMESI_MS, SAYFA_BOYUTLARI } from '../ortak/tanim-listesi';
import { TanimPenceresiDirective } from '../ortak/tanim-penceresi.directive';

/** Penceredeki kayıt satırı: seçim ve gösterim alanları hazır gelir. */
export interface BaglanacakKayitSatiri extends GridSevkKaydi {
  readonly secili: boolean;
  /** Sınır doldu ve bu kayıt seçili değil: kutu kapalıdır. */
  readonly secilemez: boolean;
  readonly miktarMetni: string;
  readonly durumAnahtari: string;
  readonly durumTonu: string;
}

/**
 * "Sevk kaydı bağla" penceresi (sefer detayı; grid-seferleri W). Sefer seçilmeden yapılmış (sefersiz), geri alınmamış
 * sevk kayıtları `GET api/grid-seferleri/{id}/baglanabilir-kayitlar`tan sunucu sayfalı gelir (yalnız kullanıcının Grid R
 * izni olan proje tiplerinden; süzme sunucudadır). Arama (proje no, barkod, ürün; ≤ 100) gecikmeli ve ilk sayfadan
 * gönderilir; istekler `switchMap` ile sıralanır.
 *
 * Seçim sayfalar arasında korunur (kimlikle tutulur); tek istekte en çok 200 kayıt bağlanır, sınır dolunca seçilmemiş
 * kutular kapanır. Gövde `{ kayitIdler, version }`: seferin pencereye verilen güncel sürümü gider. Bağlama yalnız sefer
 * ilişkisini yazar; miktar, durum ve teslim değişmez. Yola çıkmış seferde kayıtlar kesilmiş irsaliyeye ek olarak girer ve
 * revizyon bir artar; pencerede açıkça uyarılır.
 *
 * Yola çıkmış seferde "Sefere bağla"dan önce `ConfirmService` ile ayrıca onay istenir (ek geri alınamaz); vazgeçilirse
 * istek gitmez.
 *
 * 409'da (sürüm ya da kayıt artık uymuyor; hiçbiri bağlanmadı) sunucu mesajı gösterilir ve `cakisma` verilir: üst ekran
 * pencereyi kapatıp detayı yeniden yükler. 400 ve diğer hatalar pencerede kalır: sunucu mesajı gösterilir, liste yeniden
 * çekilir ve bu sayfadan seçilip yeni listede artık olmayan (bağlanamayan) kayıtlar seçimden düşer. Başka sayfalardan
 * seçilenler o sayfalar görülmeden doğrulanamaz; sunucu yine hepsini birlikte denetler.
 */
@Component({
  selector: 'app-grid-sefer-kayit-bagla',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TranslatePipe, TanimPenceresiDirective, ServerPagerComponent],
  templateUrl: './grid-sefer-kayit-bagla.component.html',
  styleUrls: [
    '../ortak/tanim-listesi.scss',
    '../ortak/tanim-penceresi.scss',
    '../ortak/grid-sefer.scss',
    './grid-sefer-kayit-bagla.component.scss',
  ],
})
export class GridSeferKayitBaglaComponent implements OnInit, AfterViewInit {
  private readonly api = inject(GridSeferService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Kayıtların bağlanacağı sefer; gövdedeki sürüm buradan okunur. */
  readonly sefer = input.required<GridSeferDetayi>();
  /** Bağlama başarılı: sunucunun döndürdüğü güncel detay. */
  readonly baglandi = output<GridSeferDetayi>();
  /** Sunucu 409 döndü: üst ekran pencereyi kapatıp detayı yeniden yüklemelidir. */
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();

  readonly SINIR = GRID_SEFER_SINIRI;
  readonly SAYFA_BOYUTLARI = SAYFA_BOYUTLARI;

  readonly arama = signal('');
  readonly sayfa = signal(1);
  readonly boyut = signal(SAYFA_BOYUTLARI[0]);
  readonly sonuc = signal<PaginatedList<GridSevkKaydi> | null>(null);
  readonly yukleniyor = signal(false);
  /** Liste alınamadı: sunucu mesajı (boş metin: varsayılan mesaj); hata yoksa null. */
  readonly listeHatasi = signal<string | null>(null);
  /** Ekrandaki sonucu üreten arama dolu muydu (boş listenin açıklaması için). */
  private readonly sonucArandi = signal(false);

  /** Seçilen kayıtlar, seçim sırasıyla; sayfa değişse de korunur. */
  readonly secilenler = signal<ReadonlyMap<number, GridSevkKaydi>>(new Map());
  readonly gonderiliyor = signal(false);
  readonly hata = signal<string | null>(null);
  readonly sorunlar = signal<string[]>([]);

  readonly seciliSayi = computed(() => this.secilenler().size);
  readonly sinirDoldu = computed(() => this.seciliSayi() >= GRID_SEFER_SINIRI.baglanacakKayit);
  readonly seciliMetni = computed(() => this.t('BAGLA_SECILI').replace('{n}', String(this.seciliSayi())));
  readonly sinirMetni = computed(() =>
    this.t('BAGLA_SINIR').replace('{n}', String(GRID_SEFER_SINIRI.baglanacakKayit)));
  readonly bosAciklamasi = computed(() => (this.sonucArandi() ? 'GRID_SEFER.BAGLA_BOS_ARAMA' : 'GRID_SEFER.BAGLA_BOS_ACIKLAMA'));

  readonly satirlar = computed<BaglanacakKayitSatiri[]>(() => {
    const dil = this.translation.currentLang();
    const secilenler = this.secilenler();
    const sinirDoldu = this.sinirDoldu();
    return (this.sonuc()?.items ?? []).map((kayit) => {
      const durum = gridSevkKaydiDurumEtiketi(kayit.durum);
      const secili = secilenler.has(kayit.id);
      return {
        ...kayit,
        secili,
        secilemez: !secili && sinirDoldu,
        miktarMetni: `${gridSeferMiktarMetni(kayit.miktar, dil)} ${kayit.birim}`,
        durumAnahtari: durum.anahtar,
        durumTonu: durum.ton,
      };
    });
  });
  readonly sayfaTumuSecili = computed(() => {
    const satirlar = this.satirlar();
    return satirlar.length > 0 && satirlar.every((s) => s.secili);
  });
  readonly sayfaKismenSecili = computed(() => !this.sayfaTumuSecili() && this.satirlar().some((s) => s.secili));

  /** Yola çıkmış seferde: kayıtlar kesilmiş irsaliyeye ek olarak girer (Rev. N+1). Yükleniyor seferde null. */
  readonly yoldaUyarisi = computed(() => this.irsaliyeMetni('BAGLA_YOLDA_UYARISI'));

  /**
   * 400 sonrası yeniden çekilen listede doğrulanacak seçimler: hata anında bu sayfadan seçilmiş kayıtlar. Yeni listede
   * yoksa (artık bağlanamıyor) seçimden düşer.
   */
  private dogrulanacakSecim: ReadonlySet<number> | null = null;

  private readonly aramaKutusu = viewChild<ElementRef<HTMLInputElement>>('aramaKutu');
  private readonly istek = new Subject<GridSeferBaglanabilirSuzgeci>();
  private readonly aramaAkisi = new Subject<void>();

  constructor() {
    this.istek
      .pipe(
        switchMap((suzgec) =>
          this.api.baglanabilirKayitlar(this.sefer().id, suzgec).pipe(map((yanit) => ({ yanit, suzgec })))),
        takeUntilDestroyed(),
      )
      .subscribe(({ yanit, suzgec }) => {
        this.yukleniyor.set(false);
        if (yanit.isSuccess && yanit.value) {
          this.secimiDogrula(yanit.value.items);
          this.sonuc.set(yanit.value);
          this.sayfa.set(yanit.value.pageNumber);
          this.sonucArandi.set(!!suzgec.arama?.trim());
          this.listeHatasi.set(null);
          return;
        }
        this.sonuc.set(null);
        this.listeHatasi.set(yanit.error ?? '');
      });
    this.aramaAkisi.pipe(debounceTime(ARAMA_GECIKMESI_MS), takeUntilDestroyed()).subscribe(() => {
      this.sayfa.set(1);
      this.yukle();
    });
  }

  ngOnInit(): void {
    this.yukle();
  }

  ngAfterViewInit(): void {
    this.aramaKutusu()?.nativeElement.focus();
  }

  yukle(): void {
    this.yukleniyor.set(true);
    this.istek.next({ arama: this.arama(), sayfa: this.sayfa(), boyut: this.boyut() });
  }

  aramaYazildi(metin: string): void {
    this.arama.set(metin);
    this.aramaAkisi.next();
  }

  sayfaDegisti(sayfa: number): void {
    this.sayfa.set(sayfa);
    this.yukle();
  }

  boyutDegisti(boyut: number): void {
    this.boyut.set(boyut);
    this.sayfa.set(1);
    this.yukle();
  }

  /** Tek kaydı seçer ya da bırakır; sınır doluyken yeni kayıt eklenmez. */
  sec(kayit: GridSevkKaydi, secili: boolean): void {
    const yeni = new Map(this.secilenler());
    if (secili) {
      if (yeni.has(kayit.id) || yeni.size >= GRID_SEFER_SINIRI.baglanacakKayit) return;
      yeni.set(kayit.id, kayit);
    } else if (!yeni.delete(kayit.id)) {
      return;
    }
    this.secilenler.set(yeni);
  }

  /** Bu sayfadaki kayıtları seçer (sınıra kadar) ya da bu sayfadakileri bırakır; diğer sayfaların seçimi kalır. */
  sayfayiSec(secili: boolean): void {
    const yeni = new Map(this.secilenler());
    for (const kayit of this.sonuc()?.items ?? []) {
      if (!secili) yeni.delete(kayit.id);
      else if (yeni.size < GRID_SEFER_SINIRI.baglanacakKayit) yeni.set(kayit.id, kayit);
    }
    this.secilenler.set(yeni);
  }

  /**
   * Başlıktaki "bu sayfayı seç" kutusu: sayfanın tamamı seçiliyse (ya da sınır dolu olduğundan eklenemiyorsa) sayfadaki
   * seçim bırakılır, değilse sayfa sınıra kadar seçilir. Kutunun işareti tıklamadan sonra seçime göre yeniden kurulur
   * (kısmi seçimde tarayıcının kendi işaretlemesi durumla uyuşmayabilir).
   */
  sayfaKutusuDegisti(kutu: HTMLInputElement): void {
    this.sayfayiSec(!this.sayfaTumuSecili() && !this.sinirDoldu());
    kutu.checked = this.sayfaTumuSecili();
    kutu.indeterminate = this.sayfaKismenSecili();
  }

  secimiTemizle(): void {
    this.secilenler.set(new Map());
  }

  async bagla(): Promise<void> {
    const kayitIdler = Array.from(this.secilenler().keys());
    if (!kayitIdler.length || this.gonderiliyor()) return;
    const sefer = this.sefer();
    this.gonderiliyor.set(true);
    // Yola çıkmış sefere ek geri alınamaz: ayrıca onaylatılır; vazgeçilirse istek gitmez.
    const ekOnayi = this.irsaliyeMetni('EK_ONAY_BAGLA')?.replace('{n}', String(kayitIdler.length));
    if (ekOnayi) {
      const onay = await this.confirm.ask({
        title: this.t('EK_ONAY_BASLIK'),
        message: duzMetin(ekOnayi),
        confirmText: this.t('EK_ONAY_BAGLA_EVET'),
        cancelText: this.t('VAZGEC'),
        type: 'warning',
      });
      if (!onay) {
        this.gonderiliyor.set(false);
        return;
      }
    }
    this.hata.set(null);
    this.sorunlar.set([]);
    this.api
      .kayitBagla(sefer.id, { kayitIdler, version: sefer.version })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((r) => {
        this.gonderiliyor.set(false);
        if (r.isSuccess && r.value) {
          this.toast.success(this.t('BAGLA_TAMAM').replace('{n}', String(kayitIdler.length)));
          this.baglandi.emit(r.value);
          return;
        }
        const mesaj = r.error || this.t('BAGLA_HATA');
        if (r.statusCode === 409 || r.statusCode === 404) {
          this.toast.error(mesaj);
          this.cakisma.emit();
          return;
        }
        this.hata.set(mesaj);
        this.sorunlar.set(sorunMetinleri(r));
        // Bazı kayıtlar artık bağlanamıyor olabilir: liste yeniden çekilir, bu sayfadan seçilip listeden çıkanlar düşer.
        const sayfadakiler = new Set((this.sonuc()?.items ?? []).map((k) => k.id));
        this.dogrulanacakSecim = new Set(kayitIdler.filter((id) => sayfadakiler.has(id)));
        this.yukle();
      });
  }

  /** X, Vazgeç, arka plan ve Esc; istek sürerken kapanmaz. */
  kapat(): void {
    if (!this.gonderiliyor()) this.kapandi.emit();
  }

  /** Bekleyen doğrulama varsa yeni sayfada olmayan seçimleri bırakır. */
  private secimiDogrula(yeniSatirlar: readonly GridSevkKaydi[]): void {
    const dogrulanacak = this.dogrulanacakSecim;
    this.dogrulanacakSecim = null;
    if (!dogrulanacak?.size) return;
    const yeniler = new Set(yeniSatirlar.map((k) => k.id));
    const kalan = new Map(this.secilenler());
    for (const id of dogrulanacak) if (!yeniler.has(id)) kalan.delete(id);
    if (kalan.size !== this.secilenler().size) this.secilenler.set(kalan);
  }

  /**
   * Yola çıkmış seferin metni: `anahtar` irsaliye no ile, `anahtar_NUMARASIZ` irsaliye no yoksa; "{rev}" = N + 1.
   * Yükleniyor seferde null.
   */
  private irsaliyeMetni(anahtar: string): string | null {
    const sefer = this.sefer();
    if (sefer.durum !== GridSeferDurum.Yolda) return null;
    const irsaliye = sefer.irsaliyeNo?.trim();
    const metin = irsaliye ? this.t(anahtar).replace('{irsaliye}', irsaliye) : this.t(`${anahtar}_NUMARASIZ`);
    return metin.replace('{rev}', String(sefer.irsaliyeRevizyonNo + 1));
  }

  private t(anahtar: string): string {
    return this.translation.translate(`GRID_SEFER.${anahtar}`);
  }
}
