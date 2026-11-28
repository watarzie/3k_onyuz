import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject, switchMap } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  GridSeferDurum,
  GridSeferSecenegi,
  gridSeferSecenegiMetni,
  gridSeferSecenekGruplari,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

let sira = 0;

/**
 * Grid sevkinde "Sefer (araç)" seçimi (tekil sevk paneli ve toplu sevk penceresi). İsteğe bağlıdır: varsayılan
 * "Seçilmedi"dir; seçilmezse sevk isteğine `gridSeferiId` hiç konmaz ve sevk bugünkü gibi sefersiz yazılır.
 *
 * Liste `GET api/grid-seferleri/acik`tan her açılışta ve "yenile"de çekilir ve iki grupta gösterilir: "Yükleniyor" ve
 * "Yola çıkmış — mevcut irsaliyeye ek" (çıkışı son 30 gün içindeki seferler; sunucu süzer). Yola çıkmış sefer seçilince
 * seçimin altında uyarı çıkar: ürün kesilmiş irsaliyeye ek olarak eklenir ve irsaliye "Rev. N+1" olur. Üst ekran
 * `irsaliyeyeEk` true iken sevk gövdesine `irsaliyeyeEkOnayi: true` koyar (sunucu Yolda seferde onaysız sevki 409 ile
 * reddeder; Yükleniyor seçimi gönderimden önce yola çıktıysa kullanıcı 409 alır ve liste yenilenir).
 *
 * Liste yüklenirken seçim boştur (üst ekrana doğrulanmamış değer gitmez); liste gelince kullanıcının o anki seçimi
 * (aynı durumdaysa) ya da (`hatirla` açıksa) hatırlanan sefer listede varsa geri seçilir, yoksa düşer. Hatırlama yalnız
 * toplu sevk penceresinde açıktır ve yalnız Yükleniyor seferi kapsar: son seçilen Yükleniyor sefer kullanıcıya özel
 * tarayıcı kaydında tutulur (proje değişse de önerilir); yola çıkmış sefer hiçbir zaman önceden seçili gelmez ve seçilmesi
 * hatırlanan değeri değiştirmez. Tekil sevk paneli her açılışta "Seçilmedi" başlar ve hatırlanan değeri ne okur ne yazar.
 *
 * Sefer seçmek ayrı izin istemez; boş listedeki "yeni sefer" bağlantısı yalnız grid-seferleri W iznine görünür.
 * `acik` ucu 403 dönerse (kullanıcının açık sefer listesini görme izni yok) bileşen hiç görünmez, hata göstermez.
 */
@Component({
  selector: 'app-grid-sefer-secimi',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe],
  templateUrl: './grid-sefer-secimi.component.html',
  styleUrl: './grid-sefer-secimi.component.scss',
})
export class GridSeferSecimiComponent implements OnInit {
  private readonly api = inject(GridSeferService);
  private readonly translation = inject(TranslationService);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.GRID_NAKLIYE;

  /** Seçili sefer; null = "Seçilmedi". Sevki gönderen ekran bu değeri okur. */
  readonly secili = model<number | null>(null);
  /** Son seçilen seferi önerip hatırla (yalnız toplu sevk penceresi). */
  readonly hatirla = input(false);

  /** null: henüz yüklenmedi. */
  readonly secenekler = signal<GridSeferSecenegi[] | null>(null);
  readonly yukleniyor = signal(false);
  readonly hata = signal<string | null>(null);
  /** Açık sefer listesini görme izni yok (403): bileşen gizlenir. */
  readonly yetkisiz = signal(false);
  readonly alanId = `grid-sefer-secimi-${++sira}`;
  readonly uyariId = `${this.alanId}-uyari`;
  readonly dustuId = `${this.alanId}-dustu`;
  /**
   * Kullanıcının seçtiği Yükleniyor sefer liste yenilenirken yola çıkmış göründüğü için seçim düştü; kullanıcı yeni bir
   * seçim yapana kadar not gösterilir (seçim sessizce kaybolmasın).
   */
  readonly secimDustu = signal(false);

  /** İki grup ("Yükleniyor", "Yola çıkmış"); boş grup çizilmez. */
  readonly gruplar = computed(() => {
    const { yukleniyor, yolda } = gridSeferSecenekGruplari(this.secenekler() ?? []);
    const satir = (s: GridSeferSecenegi) => ({ id: s.id, metin: gridSeferSecenegiMetni(s) });
    return [
      { anahtar: 'yukleniyor', etiket: 'GRID_SEFER.GRUP_YUKLENIYOR', satirlar: yukleniyor.map(satir) },
      { anahtar: 'yolda', etiket: 'GRID_SEFER.GRUP_YOLDA', satirlar: yolda.map(satir) },
    ].filter((g) => g.satirlar.length > 0);
  });
  /** Seçili seçenek yola çıkmış (Yolda) gruptansa o seçenek; değilse null. */
  readonly yoldaSecenegi = computed(() => {
    const id = this.secili();
    const secenek = id === null ? undefined : this.secenekler()?.find((s) => s.id === id);
    return secenek?.durum === GridSeferDurum.Yolda ? secenek : null;
  });
  /** Kullanıcı Yolda grubundan seçti: sevk gövdesine `irsaliyeyeEkOnayi: true` konmalı. */
  readonly irsaliyeyeEk = computed(() => this.yoldaSecenegi() !== null);
  /** Seçili sefer yola çıkmışsa seçimin altındaki uyarı metni ("Rev. N+1" ile); değilse null. */
  readonly yoldaUyarisi = computed(() => this.irsaliyeMetni('GRID_SEFER.YOLDA_EK_UYARISI'));
  /** Seçim kutusunun açıklamaları: Yolda uyarısı ve "seçim düştü" notu (ekran okuyucu seçimle birlikte okur). */
  readonly aciklamaIdleri = computed(() => {
    const idler = [this.yoldaUyarisi() ? this.uyariId : null, this.secimDustu() ? this.dustuId : null];
    return idler.filter((id): id is string => !!id).join(' ') || null;
  });
  readonly bos = computed(() => this.secenekler()?.length === 0 && this.hata() === null);
  readonly yeniSeferAcabilir = computed(() => this.permissions.canWrite(this.izin.GRID_SEFERLERI));

  private readonly istek = new Subject<void>();
  /**
   * Liste yüklenirken boşaltılan seçim ve seçildiği andaki durumu; liste gelince aynı durumdaysa geri konur (arada yola
   * çıkan Yükleniyor sefer kendiliğinden "irsaliyeye ek" seçimine dönmez).
   */
  private bekleyenSecim: { id: number; durum: GridSeferDurum } | null = null;

  constructor() {
    this.istek
      .pipe(switchMap(() => this.api.acikSeferler()), takeUntilDestroyed())
      .subscribe((r) => {
        this.yukleniyor.set(false);
        if (!r.isSuccess || !r.value) {
          this.yetkisiz.set(r.statusCode === 403);
          this.hata.set(r.statusCode === 403 ? null : (r.error ?? ''));
          this.secenekler.set([]);
          this.bekleyenSecim = null;
          this.secili.set(null);
          return;
        }
        this.yetkisiz.set(false);
        this.hata.set(null);
        this.secenekler.set(r.value);
        this.secimiDogrula(r.value);
      });
  }

  ngOnInit(): void {
    this.yenile();
  }

  /**
   * Açık sefer listesini yeniden çeker (ör. sevk 404/409 döndüğünde). Yükleme süresince seçim boşaltılır; liste gelince
   * doğrulanır.
   */
  yenile(): void {
    const id = this.secili();
    const secenek = id === null ? undefined : this.secenekler()?.find((s) => s.id === id);
    if (secenek) this.bekleyenSecim = { id: secenek.id, durum: secenek.durum };
    this.secili.set(null);
    this.yukleniyor.set(true);
    this.istek.next();
  }

  /** Yenile düğmesi: liste yüklenirken tıklama yok sayılır (düğme odakta kalsın diye kapatılmaz; `aria-busy`). */
  yenileTiklandi(): void {
    if (!this.yukleniyor()) this.yenile();
  }

  /**
   * Gönderimden önce sorulacak "kesilmiş irsaliyeye ek" onayının düz metni (çağıran `duzMetin` ile ekler); Yolda sefer
   * seçili değilse null. `adet` verilirse toplu sevk metni ("Seçili N ürün …") kullanılır.
   */
  ekOnayMesaji(adet: number | null = null): string | null {
    const anahtar = adet === null ? 'GRID_SEFER.EK_ONAY_SEVK' : 'GRID_SEFER.EK_ONAY_TOPLU';
    return this.irsaliyeMetni(anahtar)?.replace('{n}', String(adet ?? '')) ?? null;
  }

  sec(deger: string): void {
    const id = Number(deger);
    const secim = Number.isInteger(id) && id > 0 ? id : null;
    this.secimDustu.set(false);
    this.secili.set(secim);
    if (!this.hatirla()) return;
    // Yola çıkmış sefer hatırlanmaz (bir sonraki açılışta önerilmez); önceki Yükleniyor seçimi kalır.
    if (secim === null || this.yukleniyorMu(this.secenekler() ?? [], secim)) this.api.sonSeciliSeferiKaydet(secim);
  }

  /**
   * Önceki ya da hatırlanan seçim yeni listede yoksa düşer. Kullanıcının o anki seçimi yalnız aynı durumdaysa, hatırlanan
   * sefer yalnız Yükleniyor ise geri seçilir; hatırlanan değer listeyle uyumlu bırakılır.
   */
  private secimiDogrula(liste: readonly GridSeferSecenegi[]): void {
    const hatirlanan = this.hatirla() ? this.api.sonSeciliSefer() : null;
    const bekleyen = this.bekleyenSecim;
    this.bekleyenSecim = null;
    const hatirlananGecerli = hatirlanan !== null && this.yukleniyorMu(liste, hatirlanan) ? hatirlanan : null;
    const gecerli = bekleyen
      ? (liste.some((s) => s.id === bekleyen.id && s.durum === bekleyen.durum) ? bekleyen.id : null)
      : hatirlananGecerli;
    if (bekleyen?.durum === GridSeferDurum.Yukleniyor
      && liste.some((s) => s.id === bekleyen.id && s.durum === GridSeferDurum.Yolda)) {
      this.secimDustu.set(true);
    }
    this.secili.set(gecerli);
    if (!this.hatirla()) return;
    const hatirlanacak = gecerli !== null && this.yukleniyorMu(liste, gecerli) ? gecerli : hatirlananGecerli;
    if (hatirlanacak !== hatirlanan) this.api.sonSeciliSeferiKaydet(hatirlanacak);
  }

  /**
   * Seçili Yolda seferin metni: `anahtar` irsaliye no ile, `anahtar_NUMARASIZ` irsaliye no gelmemişse; "{rev}" = N + 1.
   */
  private irsaliyeMetni(anahtar: string): string | null {
    const secenek = this.yoldaSecenegi();
    if (!secenek) return null;
    const irsaliye = secenek.irsaliyeNo?.trim();
    const metin = irsaliye
      ? this.translation.translate(anahtar).replace('{irsaliye}', irsaliye)
      : this.translation.translate(`${anahtar}_NUMARASIZ`);
    return metin.replace('{rev}', String((secenek.irsaliyeRevizyonNo ?? 0) + 1));
  }

  private yukleniyorMu(liste: readonly GridSeferSecenegi[], id: number): boolean {
    return liste.some((s) => s.id === id && s.durum === GridSeferDurum.Yukleniyor);
  }
}
