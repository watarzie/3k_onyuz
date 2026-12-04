import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, input,
  output, signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, map, merge, of, switchMap, tap } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { onayaAlindi } from '../../models/common.model';
import {
  SANDIK_MALZEME_ACIKLAMA_EN_FAZLA, SANDIK_MALZEME_AD_EN_FAZLA, SANDIK_MALZEME_ARAMA_EN_FAZLA,
  SANDIK_MALZEME_BIRIMLERI, SANDIK_MALZEME_EN_FAZLA_SATIR, SandikMalzemeHatasi, SandikMalzemeListesiDto,
  SandikMalzemeTaslakSatiri, sandikMalzemeBirimAnahtari, sandikMalzemeKaydetIstegi,
  sandikMalzemeKontrolKarakteriVar, sandikMalzemeListesiHatalari, sandikMalzemeMiktarGosterimi,
  sandikMalzemeTaslagi, sandikMalzemeTaslagiDegisti,
} from '../../models/sandik-malzeme.model';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** Salt okunur tablonun hazır satırı (şablonda hesap yapılmaz). */
interface MalzemeGorunumSatiri {
  id: number;
  malzemeAdi: string;
  miktar: string;
  birim: string;
  aciklama: string;
}

/** Düzenleme tablosunun satırı. */
interface MalzemeDuzenlemeSatiri {
  satir: SandikMalzemeTaslakSatiri;
  /** 1'den başlayan sıra; bulgular bu numarayla söylenir. */
  no: number;
  hatali: boolean;
  /** Sil düğmesinin erişilebilir adı ("3. satırı sil"). */
  silEtiketi: string;
}

/** Ekranda gösterilen denetim bulgusu. */
interface MalzemeHataSatiri {
  anahtar: string;
  metin: string;
}

type TaslakAlani = 'malzemeAdi' | 'birimId' | 'miktar' | 'aciklama';

/**
 * Kaydetmenin sunucudaki reddi: 409 eski sürüm, 400 bu arada değişen durum (kalite onayı, sevk, proje kilidi…).
 * Taslak korunur; kullanıcı "Güncel listeyi yükle" ile listeyi yeniden kurar.
 */
interface KayitReddi {
  tur: 'cakisma' | 'reddedildi';
  /** 400'de sunucunun mesajı (toast kaybolunca da görünür kalır). */
  sunucuMesaji: string | null;
}

let pencereSayaci = 0;

/**
 * Sandığın malzeme kullanımı (C-19): sandığa girilen malzeme adı, kullanılan miktar ve birim. Kendi başına çalışır
 * (yalnız `sandikId` ister); 3K sandık listesinde ve sandık detayında pencere içinde, ileride kalite kontrol
 * penceresinde gömülü kullanılır.
 *
 * - Görme: sandik-malzeme-kullanimi R (+ sandığın proje tipinin 3K/sandık okuması; ekranın rotası bunu zaten ister).
 * - Düzenleme: sandik-malzeme-kullanimi W ve sunucunun `duzenlenebilir` bayrağı (sevkli, kilitli projede, sahaya aktarım kaynağında ya da kalite onaylı sandıkta kapalı,
 *   nedeni `duzenlenemezNedeni`). Kaydetme bütün listeyi sürümüyle gönderir; eski sürüm 409'dur.
 */
@Component({
  selector: 'app-sandik-malzemeleri',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  templateUrl: './sandik-malzemeleri.component.html',
  styleUrl: './sandik-malzemeleri.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandikMalzemeleriComponent {
  readonly sandikId = input.required<number>();
  /**
   * Kaydet sayfanın/pencerenin birincil işlemi mi (dolu düğme). Birincil işlemi başka olan bir pencereye gömülünce
   * (Kalite Kontrol: "Kaliteyi Onayla") false verilir; Kaydet düz `tz-btn` olur.
   */
  readonly birincilKaydet = input(true);
  /** Dışarıdan kilit (ör. gömülü olduğu pencerede kalite onayı/kaldırma sürüyor): düzenleme ve Kaydet kapalı. */
  readonly kilit = input(false);
  /** Liste kaydedildi (yeni hâli). */
  readonly kaydedildi = output<SandikMalzemeListesiDto>();

  private readonly sandikService = inject(SandikService);
  private readonly toast = inject(ToastService);
  private readonly ts = inject(TranslationService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.SANDIK;

  readonly AD_EN_FAZLA = SANDIK_MALZEME_AD_EN_FAZLA;
  readonly ACIKLAMA_EN_FAZLA = SANDIK_MALZEME_ACIKLAMA_EN_FAZLA;
  readonly birimler = SANDIK_MALZEME_BIRIMLERI;
  /** Ad önerisi listesinin sayfada tekil kimliği (bileşen birden çok kez açılabilir). */
  readonly oneriListesiId = `sandik-malzeme-oneri-${++pencereSayaci}`;

  readonly liste = signal<SandikMalzemeListesiDto | null>(null);
  readonly taslak = signal<SandikMalzemeTaslakSatiri[]>([]);
  readonly yukleniyor = signal(true);
  readonly yuklemeHatasi = signal<string | null>(null);
  readonly kaydediliyor = signal(false);
  /** Kaydetme 409 ya da 400 döndü: taslak korunur, kullanıcı güncel listeyi yükler. */
  readonly kayitReddi = signal<KayitReddi | null>(null);
  /** Kayıt ya da yükleme sürerken ya da dışarıdan kilitliyken düzenleme alanları ve düğmeler kilitlidir. */
  readonly kilitli = computed(() => this.kaydediliyor() || this.yukleniyor() || this.kilit());
  /** İlk kaydetme denemesinden sonra bulgular canlı gösterilir ve düzeltildikçe kaybolur. */
  private readonly denetimGoster = signal(false);
  readonly oneriler = signal<string[]>([]);

  readonly yazabilir = computed(() => this.permissions.canWrite(this.izin.MALZEME_KULLANIMI));
  readonly duzenleyebilir = computed(() => this.yazabilir() && this.liste()?.duzenlenebilir === true);
  readonly degisti = computed(() => {
    const liste = this.liste();
    return !!liste && this.duzenleyebilir() && sandikMalzemeTaslagiDegisti(this.taslak(), liste.satirlar);
  });
  /** Satır sınırına (100) ulaşıldı: "Satır ekle" kapanır. */
  readonly satirSiniriDolu = computed(() => this.taslak().length >= SANDIK_MALZEME_EN_FAZLA_SATIR);
  readonly bulgular = computed<SandikMalzemeHatasi[]>(() =>
    this.denetimGoster() ? sandikMalzemeListesiHatalari(this.taslak()) : []);
  readonly hataSatirlari = computed<MalzemeHataSatiri[]>(() => this.bulgular().map((b, i) => ({
    anahtar: `${b.satirNo ?? 0}-${b.kod}-${i}`,
    metin: this.hataMetni(b),
  })));
  /** Düzenleme tablosunun satırları: sıra numarası ve denetim bulgusu hazır. */
  readonly duzenlemeSatirlari = computed<MalzemeDuzenlemeSatiri[]>(() => {
    const hatali = new Set(this.bulgular().map(b => b.satirNo));
    const sil = this.ts.translate('SANDIK_MALZEME.SATIR_SIL');
    return this.taslak().map((satir, i) => ({
      satir, no: i + 1, hatali: hatali.has(i + 1), silEtiketi: sil.replace('{n}', String(i + 1)),
    }));
  });
  readonly gorunumSatirlari = computed<MalzemeGorunumSatiri[]>(() =>
    [...(this.liste()?.satirlar ?? [])]
      .sort((a, b) => a.sira - b.sira || a.id - b.id)
      .map(kayit => {
        const birimAnahtari = sandikMalzemeBirimAnahtari(kayit.birimId);
        return {
          id: kayit.id,
          malzemeAdi: kayit.malzemeAdi,
          miktar: sandikMalzemeMiktarGosterimi(kayit.miktar),
          birim: birimAnahtari ? this.ts.translate(birimAnahtari) : kayit.birimAdi,
          aciklama: kayit.aciklama ?? '',
        };
      }));
  readonly satirSayisiMetni = computed(() =>
    this.ts.translate('SANDIK_MALZEME.SATIR_SAYISI').replace('{n}', String(this.liste()?.satirlar.length ?? 0)));

  private readonly yenile$ = new Subject<void>();
  private readonly adAramasi$ = new Subject<string>();
  private yeniSatirSayaci = 0;

  constructor() {
    merge(toObservable(this.sandikId), this.yenile$.pipe(map(() => this.sandikId())))
      .pipe(
        tap(() => {
          this.yukleniyor.set(true);
          this.yuklemeHatasi.set(null);
        }),
        switchMap(id => this.sandikService.getMalzemeler(id)),
        takeUntilDestroyed(),
      )
      .subscribe(res => {
        this.yukleniyor.set(false);
        if (res.isSuccess && res.value) {
          this.listeyiKur(res.value);
        } else {
          this.yuklemeHatasi.set(res.error ?? this.ts.translate('SANDIK_MALZEME.YUKLENEMEDI'));
        }
      });

    // Ad önerisi yalnız yazma izniyle (sunucu W ister); eski yanıt yenisinin üstüne yazılmaz.
    this.adAramasi$
      .pipe(
        map(metin => metin.trim()),
        debounceTime(250),
        distinctUntilChanged(),
        switchMap(arama => !this.yazabilir() || arama.length > SANDIK_MALZEME_ARAMA_EN_FAZLA ||
          sandikMalzemeKontrolKarakteriVar(arama)
          ? of<string[]>([])
          : this.sandikService.malzemeAdlari(arama || null).pipe(map(r => (r.isSuccess ? r.value ?? [] : [])))),
        takeUntilDestroyed(),
      )
      .subscribe(adlar => this.oneriler.set(adlar));
  }

  yenile(): void {
    this.yenile$.next();
  }

  /** Taslağı kayıtlı listeye döndürür. */
  geriAl(): void {
    const liste = this.liste();
    if (!liste || this.kilitli()) return;
    this.taslak.set(sandikMalzemeTaslagi(liste.satirlar));
    this.denetimGoster.set(false);
  }

  satirEkle(): void {
    if (!this.duzenleyebilir() || this.kilitli() || this.satirSiniriDolu()) return;
    const anahtar = -(++this.yeniSatirSayaci);
    this.taslak.update(satirlar => [
      ...satirlar,
      { anahtar, id: null, malzemeAdi: '', birimId: null, miktar: '', aciklama: '' },
    ]);
    afterNextRender(() => {
      this.host.nativeElement.querySelector<HTMLInputElement>(`[data-satir="${anahtar}"] .smz-ad`)?.focus();
    }, { injector: this.injector });
  }

  satirSil(anahtar: number): void {
    if (!this.duzenleyebilir() || this.kilitli()) return;
    this.taslak.update(satirlar => satirlar.filter(s => s.anahtar !== anahtar));
  }

  satirGuncelle(anahtar: number, alan: TaslakAlani, deger: string | number | null): void {
    this.taslak.update(satirlar => satirlar.map(s => {
      if (s.anahtar !== anahtar) return s;
      if (alan === 'birimId') return { ...s, birimId: deger === null || deger === '' ? null : Number(deger) };
      return { ...s, [alan]: String(deger ?? '') };
    }));
    if (alan === 'malzemeAdi') this.adAramasi$.next(String(deger ?? ''));
  }

  /** Ad kutusuna girilince o anki metinle öneri istenir (boşsa en sık kullanılanlar). */
  adOdaklandi(ad: string): void {
    this.adAramasi$.next(ad);
  }

  kaydet(): void {
    const liste = this.liste();
    if (!liste || !this.duzenleyebilir() || this.kilitli() || !this.degisti()) return;
    this.denetimGoster.set(true);
    if (sandikMalzemeListesiHatalari(this.taslak()).length > 0) {
      this.toast.error(this.ts.translate('SANDIK_MALZEME.KAYDEDILEMEDI'));
      return;
    }

    this.kaydediliyor.set(true);
    this.sandikService.malzemeleriKaydet(liste.sandikId, sandikMalzemeKaydetIstegi(liste.surum, this.taslak()))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(res => {
        this.kaydediliyor.set(false);
        if (!res.isSuccess) {
          this.toast.error(res.error ?? this.ts.translate('SANDIK_MALZEME.KAYDEDILEMEDI'));
          // Taslak korunur. 409: eski sürüm; 400: sandığın durumu bu arada değişmiş olabilir (kalite onayı, sevk,
          // proje kilidi). İkisinde de kullanıcı güncel listeyi yükler; durum koduna bakılır, metne değil.
          if (res.statusCode === 409) {
            this.kayitReddi.set({ tur: 'cakisma', sunucuMesaji: null });
          } else if (res.statusCode === 400) {
            this.kayitReddi.set({ tur: 'reddedildi', sunucuMesaji: res.error ?? null });
          }
          return;
        }
        if (onayaAlindi(res)) {
          this.toast.info(this.ts.translate('SANDIK_MALZEME.ONAYA_ALINDI'));
          return;
        }
        if (!res.value) return;
        this.listeyiKur(res.value);
        this.toast.success(this.ts.translate('SANDIK_MALZEME.KAYDEDILDI').replace('{no}', res.value.sandikNo));
        this.kaydedildi.emit(res.value);
      });
  }

  private listeyiKur(liste: SandikMalzemeListesiDto): void {
    this.liste.set(liste);
    this.taslak.set(sandikMalzemeTaslagi(liste.satirlar));
    this.denetimGoster.set(false);
    this.kayitReddi.set(null);
  }

  private hataMetni(bulgu: SandikMalzemeHatasi): string {
    const metin = this.ts.translate(`SANDIK_MALZEME.HATA.${bulgu.kod}`).replace('{ad}', bulgu.ad ?? '');
    return bulgu.satirNo === null
      ? metin
      : `${this.ts.translate('SANDIK_MALZEME.SATIR_NO').replace('{n}', String(bulgu.satirNo))}: ${metin}`;
  }
}
