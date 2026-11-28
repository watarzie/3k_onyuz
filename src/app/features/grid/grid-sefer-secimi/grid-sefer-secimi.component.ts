import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject, switchMap } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { GridSeferSecenegi, gridSeferSecenegiMetni } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

let sira = 0;

/**
 * Grid sevkinde "Sefer (araç)" seçimi (tekil sevk paneli ve toplu sevk penceresi). İsteğe bağlıdır: varsayılan
 * "Seçilmedi"dir; seçilmezse sevk isteğine `gridSeferiId` hiç konmaz ve sevk bugünkü gibi sefersiz yazılır.
 *
 * Liste `GET api/grid-seferleri/acik`tan (yalnız Yukleniyor seferler) her açılışta ve "yenile"de çekilir. Liste
 * yüklenirken seçim boştur (üst ekrana doğrulanmamış değer gitmez); liste gelince önceki seçim ya da (`hatirla` açıksa)
 * hatırlanan sefer listede varsa geri seçilir, yoksa düşer. Hatırlama yalnız toplu sevk penceresinde açıktır: son seçilen
 * sefer kullanıcıya özel tarayıcı kaydında tutulur (proje değişse de önerilir). Tekil sevk paneli her açılışta
 * "Seçilmedi" başlar ve hatırlanan değeri ne okur ne yazar.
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

  readonly secenekSatirlari = computed(() =>
    (this.secenekler() ?? []).map((s) => ({ id: s.id, metin: gridSeferSecenegiMetni(s) })));
  readonly bos = computed(() => this.secenekler()?.length === 0 && this.hata() === null);
  readonly yeniSeferAcabilir = computed(() => this.permissions.canWrite(this.izin.GRID_SEFERLERI));

  private readonly istek = new Subject<void>();
  /** Liste yüklenirken boşaltılan seçim; liste gelince doğrulanıp geri konur. */
  private bekleyenSecim: number | null = null;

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
    this.bekleyenSecim = this.secili() ?? this.bekleyenSecim;
    this.secili.set(null);
    this.yukleniyor.set(true);
    this.istek.next();
  }

  sec(deger: string): void {
    const id = Number(deger);
    const secim = Number.isInteger(id) && id > 0 ? id : null;
    this.secili.set(secim);
    if (this.hatirla()) this.api.sonSeciliSeferiKaydet(secim);
  }

  /** Önceki ya da hatırlanan seçim yeni listede yoksa düşer; hatırlanan değer listeyle uyumlu bırakılır. */
  private secimiDogrula(liste: readonly GridSeferSecenegi[]): void {
    const hatirlanan = this.hatirla() ? this.api.sonSeciliSefer() : null;
    const aday = this.bekleyenSecim ?? hatirlanan;
    this.bekleyenSecim = null;
    const gecerli = aday !== null && liste.some((s) => s.id === aday) ? aday : null;
    this.secili.set(gecerli);
    if (this.hatirla() && gecerli !== hatirlanan) this.api.sonSeciliSeferiKaydet(gecerli);
  }
}
