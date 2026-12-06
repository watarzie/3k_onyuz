import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { SandikKaliteMaddeSonucu } from '../../../core/constants/enums';
import { TranslationService } from '../../../core/services/translation.service';
import {
  SandikKaliteKontrolDto, SandikKaliteTonu, sandikKaliteIsaretBilgisi, sandikKaliteMaddeOzeti,
  sandikKaliteMaddeSonucGorunumu,
} from '../../models/sandik-kalite-kontrol.model';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** Salt okunur madde satırı (şablonda hesap yapılmaz). */
interface MaddeSonucSatiri {
  tanimId: number;
  sira: number;
  baslik: string;
  aciklama: string | null;
  sonucAnahtari: string;
  ton: SandikKaliteTonu;
  ikon: string;
  uygunsuzluk: string | null;
  isaretBilgisi: string | null;
}

function dolu(metin: string | null | undefined): string | null {
  const kirpik = metin?.trim();
  return kirpik ? kirpik : null;
}

/**
 * Sandığın kontrol maddelerinin salt okunur sonuçları (C-21): her aktif madde sırayla başlık, açıklama, sonuç
 * (Uygun / Uygun değil / Kontrol edilmedi), varsa uygunsuzluk açıklaması ve "işaretleyen · tarih". Üstte "Uygun x/N"
 * ve uygun olmayan madde sayısı. İşlem düğmesi yoktur; veri girdiyle gelir.
 */
@Component({
  selector: 'app-sandik-kalite-madde-sonuclari',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './sandik-kalite-madde-sonuclari.component.html',
  styleUrl: './sandik-kalite-madde-sonuclari.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandikKaliteMaddeSonuclariComponent {
  readonly kontrol = input.required<SandikKaliteKontrolDto>();

  private readonly ts = inject(TranslationService);

  readonly satirlar = computed<MaddeSonucSatiri[]>(() =>
    [...this.kontrol().maddeler]
      .sort((a, b) => a.sira - b.sira)
      .map((m) => {
        const g = sandikKaliteMaddeSonucGorunumu(m.sonuc);
        return {
          tanimId: m.tanimId,
          sira: m.sira,
          baslik: m.baslik,
          aciklama: dolu(m.aciklama),
          sonucAnahtari: g.anahtar,
          ton: g.ton,
          ikon: g.ikon,
          uygunsuzluk: m.sonuc === SandikKaliteMaddeSonucu.UygunDegil ? dolu(m.uygunsuzlukAciklamasi) : null,
          isaretBilgisi: m.sonuc !== null ? sandikKaliteIsaretBilgisi(m) : null,
        };
      }));

  /** Bütün aktif maddeler Uygun (sayaç yeşil). */
  readonly tamam = computed(() => {
    const k = this.kontrol();
    return k.toplamMadde > 0 && k.uygunSayisi >= k.toplamMadde;
  });

  /** "Uygun 4/5" ve "1 madde uygun değil" (yoksa null). */
  private readonly ozet = computed(() => {
    this.ts.currentLang();
    return sandikKaliteMaddeOzeti(this.kontrol(), {
      uygun: this.ts.translate('KALITE_KONTROL.MADDELER_SAYAC'),
      uygunsuz: this.ts.translate('KALITE_KONTROL.MADDELER_UYGUNSUZ'),
    });
  });
  readonly uygunMetni = computed(() => this.ozet().uygun);
  readonly uygunsuzMetni = computed(() => this.ozet().uygunsuz);
}
