import { Directive, ElementRef, HostListener, Input, OnInit, Optional } from '@angular/core';
import { NgControl } from '@angular/forms';

export type AutocorrectMode = 'name' | 'text' | 'code' | 'aadhaar' | 'phone' | '';

@Directive({
  selector: '[appUppercaseAutocorrect]',
  standalone: true
})
export class UppercaseAutocorrectDirective implements OnInit {
  @Input('appUppercaseAutocorrect') mode: AutocorrectMode = 'text';

  constructor(
    private el: ElementRef<HTMLInputElement | HTMLTextAreaElement>,
    @Optional() private ngControl: NgControl
  ) {}

  ngOnInit(): void {
    const native = this.el.nativeElement;
    if (this.mode === 'text' || this.mode === '') {
      native.setAttribute('autocorrect', 'on');
      native.setAttribute('spellcheck', 'true');
    } else {
      native.setAttribute('autocorrect', 'off');
      native.setAttribute('spellcheck', 'false');
    }
    if (this.mode === 'name' || this.mode === 'text' || this.mode === 'code' || this.mode === '') {
      native.style.textTransform = 'uppercase';
    }
  }

  @HostListener('input', ['$event'])
  onInput(event: Event): void {
    const input = this.el.nativeElement;
    const raw = input.value ?? '';
    const start = input.selectionStart ?? raw.length;
    const end = input.selectionEnd ?? raw.length;

    const transformed = this.transform(raw, false);
    if (transformed !== raw) {
      input.value = transformed;
      this.syncControl(transformed);

      // Keep cursor stable
      const diff = transformed.length - raw.length;
      const newPos = Math.max(0, Math.min(transformed.length, start + diff));
      try {
        input.setSelectionRange(newPos, Math.max(newPos, end + diff));
      } catch {
        // Ignore for input types that do not support selectionRange
      }
    }
  }

  @HostListener('blur')
  onBlur(): void {
    const input = this.el.nativeElement;
    const raw = input.value ?? '';
    const cleaned = this.transform(raw, true);
    if (cleaned !== raw) {
      input.value = cleaned;
      this.syncControl(cleaned);
    }
  }

  private transform(val: string, isBlur: boolean): string {
    const activeMode = this.mode || 'text';

    if (activeMode === 'name') {
      let out = val.toUpperCase().replace(/[^A-Z\s.'-]/g, '');
      out = out.replace(/\s{2,}/g, ' ');
      if (isBlur) out = out.trim();
      return out;
    }

    if (activeMode === 'code') {
      let out = val.toUpperCase().replace(/\s+/g, '');
      if (isBlur) out = out.trim();
      return out;
    }

    if (activeMode === 'aadhaar') {
      const digits = val.replace(/\D/g, '').slice(0, 12);
      const parts: string[] = [];
      for (let i = 0; i < digits.length; i += 4) {
        parts.push(digits.slice(i, i + 4));
      }
      return parts.join('-');
    }

    if (activeMode === 'phone') {
      let digits = val.replace(/\D/g, '');
      if (digits.length > 10 && digits.startsWith('91')) {
        digits = digits.slice(2);
      } else if (digits.length === 11 && digits.startsWith('0')) {
        digits = digits.slice(1);
      }
      return digits.slice(0, 10);
    }

    // Default 'text' (e.g., address, school name)
    let out = val.toUpperCase().replace(/\s{2,}/g, ' ');
    if (isBlur) out = out.trim();
    return out;
  }

  private syncControl(val: string): void {
    if (this.ngControl?.control) {
      this.ngControl.control.setValue(val, { emitEvent: true, emitModelToViewChange: false });
    }
  }
}
