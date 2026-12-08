import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { SandikKaliteKutusu } from '../../models/index';

/**
 * Sandık kartının kalite kutusu (3K ve Grid sandık kartı aynı): onaylıda yeşil "Kontrol edildi" ve onay simgesi,
 * onaysızda kırmızı saat simgesi ve "Kalite kontrol bekliyor"; madde sonucu varsa ikinci satırda "x/N madde uygun"
 * ve "Düzeltme bekliyor". Görünüm `sandikKaliteKutusu()` ile hazırlanır.
 *
 * - `kutu.dugme` true ise kutu kalite penceresini açan düğmedir: tıklama ve Enter kartın tıklamasına düşmez,
 *   `ac` olayı özgün olayla yayılır. Değilse düz durum bilgisidir (tıklanmaz).
 * - `vurgulu`: onay bekleyen sandıkta onaycıya hafif nabız (azaltılmış hareket tercihinde durur).
 * - `damga`: onay bu sayfada yeni verildi; yeşil kutu bir kez giriş animasyonuyla gelir, bitince `damgaBitti`.
 */
@Component({
  selector: 'app-sandik-kalite-kutusu',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './sandik-kalite-kutusu.component.html',
  styleUrl: './sandik-kalite-kutusu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandikKaliteKutusuComponent {
  readonly kutu = input.required<SandikKaliteKutusu>();
  /** Onaycıya "burada işin var" vurgusu (yalnız düğme ve onaysız kutuda). */
  readonly vurgulu = input(false);
  /** Onay bu sayfada yeni verildi: giriş animasyonu bir kez oynar. */
  readonly damga = input(false);
  /** Düğme tıklandı; kartın tıklaması durdurulmuştur. */
  readonly ac = output<Event>();
  /** Giriş animasyonu bitti (kullanan taraf `damga`'yı kapatır ki yeniden çizimde tekrar oynamasın). */
  readonly damgaBitti = output<void>();

  tiklandi(olay: Event): void {
    olay.preventDefault();
    olay.stopPropagation();
    this.ac.emit(olay);
  }

  /** Yalnız kutunun kendi animasyonu sayılır (içteki simgenin animasyonu kabarcıklanır). */
  animasyonBitti(olay: AnimationEvent): void {
    if (this.damga() && olay.target === olay.currentTarget) this.damgaBitti.emit();
  }
}
