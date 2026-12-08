import { Component, OnDestroy, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { decodeAadhaarQrText, ParsedAadhaarData } from '../../shared/utils/aadhaar-qr-parser.util';

@Component({
  selector: 'app-aadhaar-qr-scanner-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatTabsModule,
    MatProgressBarModule
  ],
  template: `
    <div class="qr-dialog-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>qr_code_scanner</mat-icon>
          </div>
          <div>
            <h2 class="dialog-title">Scan Aadhaar QR to Auto-Fill</h2>
            <p class="dialog-subtitle">100% Free &amp; Offline UIDAI Secure QR Decoder • Auto-fills Name, DOB, Father Name &amp; Full Address</p>
          </div>
        </div>
        <button mat-icon-button type="button" class="close-btn" (click)="close()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (processing) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <div class="dialog-body">
        @if (!parsedData) {
          <mat-tab-group (selectedIndexChange)="onModeTabChange($event)">
            <!-- MODE 1: UPLOAD AADHAAR QR IMAGE -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">upload_file</mat-icon>
                <span>Upload Aadhaar Photo</span>
              </ng-template>
              <div class="tab-panel">
                <div class="upload-dropzone" (click)="fileInput.click()">
                  <input
                    #fileInput
                    type="file"
                    accept="image/*"
                    style="display:none"
                    (change)="onFileSelected($event)" />
                  <mat-icon class="upload-ic">add_photo_alternate</mat-icon>
                  <h4>Click to Select Aadhaar Card Photo (Front / Back with QR)</h4>
                  <p>Tip: Clear photo of the QR code on Aadhaar card works instantly (JPG / PNG / WebP)</p>
                </div>
              </div>
            </mat-tab>

            <!-- MODE 2: LIVE CAMERA SCAN -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">photo_camera</mat-icon>
                <span>Live Camera Scan</span>
              </ng-template>
              <div class="tab-panel camera-panel">
                <div class="video-frame">
                  <video #videoEl autoplay playsinline muted class="camera-video"></video>
                  @if (!cameraActive) {
                    <div class="camera-placeholder">
                      <mat-icon>videocam</mat-icon>
                      <p>Point your camera at the Aadhaar Card QR code</p>
                      <button mat-flat-button color="primary" type="button" (click)="startCamera()">
                        <mat-icon>play_arrow</mat-icon>
                        Start Camera Scanner
                      </button>
                    </div>
                  }
                </div>
                @if (cameraActive) {
                  <button mat-stroked-button color="warn" type="button" (click)="stopCamera()">
                    <mat-icon>stop</mat-icon>
                    Stop Camera
                  </button>
                }
              </div>
            </mat-tab>

            <!-- MODE 3: USB 2D SCANNER / RAW QR TEXT -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">barcode_reader</mat-icon>
                <span>USB Scanner / Paste QR</span>
              </ng-template>
              <div class="tab-panel">
                <mat-form-field appearance="outline" class="full-w">
                  <mat-label>Scan with USB 2D QR Scanner or Paste Raw Aadhaar QR String</mat-label>
                  <textarea
                    matInput
                    rows="4"
                    [formControl]="rawQrControl"
                    placeholder="Click here and scan Aadhaar QR using USB barcode/QR gun, or paste decoded QR text..."></textarea>
                </mat-form-field>
                <button mat-flat-button color="primary" type="button" (click)="decodeManualText()" [disabled]="!rawQrControl.value?.trim()">
                  <mat-icon>auto_fix_high</mat-icon>
                  Decode &amp; Preview Details
                </button>
              </div>
            </mat-tab>
          </mat-tab-group>

          @if (errorMsg) {
            <div class="error-banner">
              <mat-icon>error_outline</mat-icon>
              <span>{{ errorMsg }}</span>
            </div>
          }
        } @else {
          <!-- DECODED PREVIEW CARD -->
          <div class="preview-card">
            <div class="preview-header">
              <mat-icon>verified</mat-icon>
              <div>
                <strong>Aadhaar QR Decoded Successfully!</strong>
                <span class="format-tag">{{ parsedData.format === 'UIDAI_XML' ? 'UIDAI XML QR' : 'UIDAI Secure QR' }}</span>
              </div>
            </div>

            <div class="preview-grid">
              @if (parsedData.studentName) {
                <div class="p-item"><label>Student Name</label><strong>{{ parsedData.studentName }}</strong></div>
              }
              @if (parsedData.parentName) {
                <div class="p-item"><label>Father / Guardian Name</label><strong>{{ parsedData.parentName }}</strong></div>
              }
              @if (parsedData.dateOfBirth) {
                <div class="p-item"><label>Date of Birth</label><strong>{{ parsedData.dateOfBirth }}</strong></div>
              }
              @if (parsedData.gender) {
                <div class="p-item"><label>Gender</label><strong>{{ parsedData.gender }}</strong></div>
              }
              @if (parsedData.aadhaarNumber) {
                <div class="p-item"><label>Aadhaar Number</label><strong>{{ parsedData.aadhaarNumber }}</strong></div>
              } @else if (parsedData.aadhaarLast4) {
                <div class="p-item"><label>Aadhaar (Last 4 Digits)</label><strong>XXXX-XXXX-{{ parsedData.aadhaarLast4 }}</strong></div>
              }
              @if (parsedData.pinCode) {
                <div class="p-item"><label>PIN Code</label><strong>{{ parsedData.pinCode }}</strong></div>
              }
              @if (parsedData.houseStreet) {
                <div class="p-item span-2"><label>House / Street / Landmark</label><strong>{{ parsedData.houseStreet }}</strong></div>
              }
              @if (parsedData.cityOrVillage) {
                <div class="p-item"><label>City / Village / PO</label><strong>{{ parsedData.cityOrVillage }}</strong></div>
              }
              @if (parsedData.block) {
                <div class="p-item"><label>Block / Sub-District</label><strong>{{ parsedData.block }}</strong></div>
              }
              @if (parsedData.district) {
                <div class="p-item"><label>District</label><strong>{{ parsedData.district }}</strong></div>
              }
              @if (parsedData.state) {
                <div class="p-item"><label>State</label><strong>{{ parsedData.state }}</strong></div>
              }
            </div>
          </div>
        }
      </div>

      <div class="dialog-footer">
        @if (parsedData) {
          <button mat-stroked-button type="button" (click)="resetScan()">
            <mat-icon>refresh</mat-icon>
            Scan Again
          </button>
          <button mat-flat-button color="primary" type="button" (click)="applyToForm()">
            <mat-icon>check_circle</mat-icon>
            Apply to Admission Form
          </button>
        } @else {
          <button mat-stroked-button type="button" (click)="close()">Cancel</button>
        }
      </div>
    </div>
  `,
  styles: [`
    .qr-dialog-shell {
      display: flex;
      flex-direction: column;
      max-width: 640px;
      width: 100%;
    }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .header-icon-box {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .dialog-title {
      margin: 0;
      font-size: 1.1rem;
      font-weight: 700;
      color: #1e3a8a;
    }
    .dialog-subtitle {
      margin: 2px 0 0;
      font-size: 0.78rem;
      color: #3b82f6;
    }
    .close-btn { color: #64748b; }
    .close-btn:hover { color: #1e293b; }

    .dialog-body {
      padding: 18px 20px;
      max-height: 70vh;
      overflow-y: auto;
    }
    .tab-ic { margin-right: 6px; font-size: 18px; width: 18px; height: 18px; }
    .tab-panel {
      padding: 18px 4px 8px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .upload-dropzone {
      border: 2px dashed #93c5fd;
      border-radius: 12px;
      background: #f8fafc;
      padding: 32px 20px;
      text-align: center;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover {
        border-color: #2563eb;
        background: #eff6ff;
      }

      .upload-ic { font-size: 44px; width: 44px; height: 44px; color: #2563eb; }
      h4 { margin: 8px 0 4px; color: #1e3a8a; font-weight: 700; font-size: 0.95rem; }
      p { margin: 0; color: #64748b; font-size: 0.8rem; }
    }
    .camera-panel { align-items: center; }
    .video-frame {
      width: 100%;
      min-height: 260px;
      border-radius: 12px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      overflow: hidden;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .camera-video {
      width: 100%;
      max-height: 300px;
      object-fit: cover;
      display: block;
    }
    .camera-placeholder {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      color: #475569;
      padding: 20px;
      text-align: center;

      mat-icon { font-size: 40px; width: 40px; height: 40px; color: #2563eb; }
      p { margin: 0; font-size: 0.85rem; }
    }
    .full-w { width: 100%; }

    .error-banner {
      margin-top: 12px;
      padding: 10px 14px;
      border-radius: 8px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      font-size: 0.82rem;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .preview-card {
      border: 1px solid #bbf7d0;
      background: #f0fdf4;
      border-radius: 12px;
      padding: 16px;
    }
    .preview-header {
      display: flex;
      align-items: center;
      gap: 10px;
      color: #166534;
      margin-bottom: 14px;

      mat-icon { color: #16a34a; font-size: 26px; width: 26px; height: 26px; }
      strong { display: block; font-size: 0.95rem; }
      .format-tag {
        font-size: 0.7rem;
        font-weight: 700;
        background: #dcfce7;
        color: #15803d;
        padding: 1px 8px;
        border-radius: 999px;
      }
    }
    .preview-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .p-item {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;

      &.span-2 { grid-column: span 2; }
      label { font-size: 0.7rem; color: #64748b; font-weight: 600; text-transform: uppercase; }
      strong { font-size: 0.86rem; color: #0f172a; }
    }

    .dialog-footer {
      padding: 12px 20px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }

    @media (max-width: 600px) {
      .preview-grid { grid-template-columns: 1fr; }
      .p-item.span-2 { grid-column: span 1; }
    }
  `]
})
export class AadhaarQrScannerDialogComponent implements OnDestroy {
  @ViewChild('videoEl') videoEl?: ElementRef<HTMLVideoElement>;

  rawQrControl = new FormControl('');
  processing = false;
  cameraActive = false;
  errorMsg = '';
  parsedData: ParsedAadhaarData | null = null;

  private mediaStream: MediaStream | null = null;
  private scanTimer: any = null;

  constructor(private dialogRef: MatDialogRef<AadhaarQrScannerDialogComponent>) {}

  ngOnDestroy(): void {
    this.stopCamera();
  }

  onModeTabChange(idx: number): void {
    this.errorMsg = '';
    if (idx !== 1) {
      this.stopCamera();
    }
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file) return;

    this.errorMsg = '';
    this.processing = true;

    try {
      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      if (!BarcodeDetectorCtor) {
        this.errorMsg = 'Your browser does not support native QR scanning. Please use Chrome/Edge (desktop or mobile) or the USB Scanner tab.';
        this.processing = false;
        return;
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const bitmap = await createImageBitmap(file);
      const barcodes = await detector.detect(bitmap);
      bitmap.close();

      if (!barcodes || barcodes.length === 0) {
        this.errorMsg = 'No Aadhaar QR code detected in this image. Please upload a clearer, closer photo of the Aadhaar QR code.';
        this.processing = false;
        return;
      }

      await this.processRawQrValue(barcodes[0].rawValue || '');
    } catch (err: any) {
      this.errorMsg = 'Could not scan QR from image: ' + (err?.message || 'Try a clearer photo.');
    } finally {
      this.processing = false;
      if (input) input.value = '';
    }
  }

  async startCamera(): Promise<void> {
    this.errorMsg = '';
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      this.errorMsg = 'Live camera QR detection requires Chrome or Edge browser. You can still use "USB Scanner / Paste QR" tab.';
      return;
    }

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      if (this.videoEl?.nativeElement) {
        this.videoEl.nativeElement.srcObject = this.mediaStream;
        await this.videoEl.nativeElement.play();
      }
      this.cameraActive = true;

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      this.scanTimer = setInterval(async () => {
        if (!this.cameraActive || !this.videoEl?.nativeElement || this.processing) return;
        const vid = this.videoEl.nativeElement;
        if (vid.readyState < 2) return;
        try {
          const codes = await detector.detect(vid);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            this.stopCamera();
            await this.processRawQrValue(codes[0].rawValue);
          }
        } catch {
          // ignore frame detection error
        }
      }, 350);
    } catch (err: any) {
      this.errorMsg = 'Camera access denied or unavailable: ' + (err?.message || 'Please allow camera permission.');
      this.stopCamera();
    }
  }

  stopCamera(): void {
    if (this.scanTimer) {
      clearInterval(this.scanTimer);
      this.scanTimer = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }
    if (this.videoEl?.nativeElement) {
      this.videoEl.nativeElement.srcObject = null;
    }
    this.cameraActive = false;
  }

  async decodeManualText(): Promise<void> {
    await this.processRawQrValue(this.rawQrControl.value || '');
  }

  private async processRawQrValue(raw: string): Promise<void> {
    this.processing = true;
    this.errorMsg = '';
    try {
      const parsed = await decodeAadhaarQrText(raw);
      if (!parsed) {
        this.errorMsg = 'QR scanned, but it is not a recognized UIDAI Aadhaar QR format. Please scan the official Aadhaar card QR.';
      } else {
        this.parsedData = parsed;
      }
    } catch (err: any) {
      this.errorMsg = 'Failed to decode Aadhaar QR: ' + (err?.message || 'Invalid QR payload');
    } finally {
      this.processing = false;
    }
  }

  resetScan(): void {
    this.parsedData = null;
    this.errorMsg = '';
    this.rawQrControl.setValue('');
  }

  applyToForm(): void {
    if (this.parsedData) {
      this.dialogRef.close(this.parsedData);
    }
  }

  close(): void {
    this.stopCamera();
    this.dialogRef.close(null);
  }
}
