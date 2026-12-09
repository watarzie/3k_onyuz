import {
  ChangeDetectionStrategy, Component, ElementRef, OnInit, afterNextRender, computed, inject, input, output, signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { GunlukSandikTakibiService } from '../../../core/services/gunluk-sandik-takibi.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  SandikKaliteMaddeSonuclariComponent,
} from '../../../shared/components/sandik-kalite-madde-sonuclari/sandik-kalite-madde-sonuclari.component';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import {
  ApiResult, GunlukSandikSatiriDto, SandikKaliteKontrolDto, gunlukOnayBasligi, sandikKaliteDurumGorunumu,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

type YuklemeDurumu = 'yukleniyor' | 'hata' | 'tamam';

/**
 * Günlük Sandık Takibi'nde satıra tıklanınca açılan salt okunur madde sonuçları penceresi (C-22). Sonuçlar ekranın
 * kendi ucundan (`GET gunluk-sandik-takibi/sandik/{id}/kalite`, aynı R izni) gelir; işlem düğmesi yoktur. Başlıkta
 * sandık, proje ve güncel kalite durumu yazar (yanıt gelene kadar satırın verisiyle). Onaylayan · tarih yeşil
 * "onaylı" görünümüyle yalnız güncel durum Onaylandı iken yazılır; Onay Alan satırında o günün onay kaydının
 * bugünkü durumu (Geçerli / Kaldırıldı / Düştü) rozetle yazılır ve kayıt geçerli değilse onayı veren nötr tonla
 * gösterilir ({@link gunlukOnayBasligi}).
 *
 * Klavye: açılışta odak kapat düğmesine gelir; Tab pencere içinde döner, Esc kapatır, kapanınca odak satıra döner
 * ({@link TanimPenceresiDirective}).
 */
@Component({
  selector: 'app-gunluk-sandik-kalite-detayi',
  standalone: true,
  imports: [TranslatePipe, TanimPenceresiDirective, SandikKaliteMaddeSonuclariComponent],
  templateUrl: './gunluk-sandik-kalite-detayi.component.html',
  styleUrl: './gunluk-sandik-kalite-detayi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GunlukSandikKaliteDetayiComponent implements OnInit {
  readonly satir = input.required<GunlukSandikSatiriDto>();
  readonly kapat = output<void>();

  private readonly servis = inject(GunlukSandikTakibiService);
  private readonly ts = inject(TranslationService);
  private readonly kapatDugmesi = viewChild.required<ElementRef<HTMLButtonElement>>('kapatDugmesi');
  /** Yükleme isteği; "Tekrar dene" eskisinin yanıtını bekletmez (switchMap). */
  private readonly yuklemeIstegi = new Subject<number>();

  readonly kontrol = signal<SandikKaliteKontrolDto | null>(null);
  readonly durum = signal<YuklemeDurumu>('yukleniyor');
  /** Sunucunun hata mesajı ("Takip: …" ekiyle); yoksa genel metin gösterilir. */
  readonly hataMesaji = signal<string | null>(null);

  readonly altBaslik = computed(() => {
    this.ts.currentLang();
    const s = this.satir();
    const proje = s.musteri?.trim() ? `${s.projeNo} · ${s.musteri.trim()}` : s.projeNo;
    return this.ts.translate('GUNLUK_SANDIK.DETAY_ALT').replace('{no}', s.sandikNo).replace('{proje}', proje);
  });
  /** Güncel kalite durumu: yanıt geldiyse onunki, gelmediyse satırınki. */
  private readonly guncelDurum = computed(() => {
    const k = this.kontrol();
    return k ? k.kaliteDurumu : this.satir().kaliteDurumu;
  });
  readonly kaliteDurumu = computed(() => sandikKaliteDurumGorunumu(this.guncelDurum()));
  /** Onay bilgisi (yalnız güncel onaylıda yeşil) ve Onay Alan satırında onay kaydının bugünkü durumu. */
  readonly onayBasligi = computed(() => gunlukOnayBasligi(this.satir(), this.guncelDurum()));

  constructor() {
    afterNextRender(() => this.kapatDugmesi().nativeElement.focus());
    this.yuklemeIstegi.pipe(
      switchMap((sandikId) => {
        this.durum.set('yukleniyor');
        this.hataMesaji.set(null);
        // Ağ hatası akışı bitirmesin: "Tekrar dene" yeniden istek atabilsin.
        return this.servis.kaliteDetayi(sandikId).pipe(
          catchError(() => of<ApiResult<SandikKaliteKontrolDto>>({ isSuccess: false })));
      }),
      takeUntilDestroyed(),
    ).subscribe((res) => {
      if (res.isSuccess && res.value) {
        this.kontrol.set(res.value);
        this.durum.set('tamam');
      } else {
        this.hataMesaji.set(res.error ?? null);
        this.durum.set('hata');
      }
    });
  }

  ngOnInit(): void {
    this.yukle();
  }

  yukle(): void {
    this.yuklemeIstegi.next(this.satir().sandikId);
  }
}
