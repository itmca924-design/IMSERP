import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface SpeakerProtocolPreset {
  protocol: string;
  label: string;
  defaultPort: number;
  endpointTemplate: string;
  requiresLocalBridge: boolean;
  setupHint: string;
}

export const DEFAULT_SPEAKER_PRESETS: SpeakerProtocolPreset[] = [
  {
    protocol: 'GenericHttp',
    label: 'ESP32 / ESP8266 / DIY Wi-Fi Speaker (HTTP)',
    defaultPort: 80,
    endpointTemplate: 'http://{ip}:{port}/api/play?action={action}&name={period}&message={message}&room={room}',
    requiresLocalBridge: false,
    setupHint: 'Direct local HTTP endpoint on Port 80 (ideal for DIY ESP32/ESP8266 or Android HTTP receiver).'
  },
  {
    protocol: 'GoogleNestCast',
    label: 'Google Nest / Home / Chromecast Audio',
    defaultPort: 8009,
    endpointTemplate: 'http://127.0.0.1:5055/api/speaker/play?protocol=cast&ip={ip}&port={port}&action={action}&name={period}&message={message}&audioUrl={audioUrl}&lang={lang}',
    requiresLocalBridge: true,
    setupHint: 'Save Google Nest Wi-Fi IP (Port 8009). Bell Standby routes Cast/TTS via Local Speaker Bridge (Port 5055).'
  },
  {
    protocol: 'ArylicLinkplay',
    label: 'Arylic / Linkplay Wi-Fi Audio Receiver',
    defaultPort: 80,
    endpointTemplate: 'http://{ip}:{port}/httpapi.asp?command=setPlayerCmd:play:{audioUrl}',
    requiresLocalBridge: false,
    setupHint: 'Works directly over LAN/Wi-Fi via Linkplay HTTP API and streams ERP bell audio.'
  },
  {
    protocol: 'HikvisionIsapi',
    label: 'Hikvision IP Horn / Ceiling Speaker',
    defaultPort: 80,
    endpointTemplate: 'http://127.0.0.1:5055/api/speaker/play?protocol=hikvision&ip={ip}&port={port}&action={action}&name={period}&message={message}&audioUrl={audioUrl}',
    requiresLocalBridge: true,
    setupHint: 'Save Hikvision Speaker LAN IP (Port 80). Dispatches authenticated ISAPI audio via Local Speaker Bridge.'
  },
  {
    protocol: 'DlnaUpnp',
    label: 'DLNA / UPnP Smart Wi-Fi Speaker',
    defaultPort: 1400,
    endpointTemplate: 'http://127.0.0.1:5055/api/speaker/play?protocol=dlna&ip={ip}&port={port}&action={action}&name={period}&audioUrl={audioUrl}',
    requiresLocalBridge: true,
    setupHint: 'Works with any DLNA/UPnP Wi-Fi speaker via Local Speaker Bridge.'
  },
  {
    protocol: 'CustomTemplate',
    label: 'Custom / Future Wi-Fi Speaker Endpoint',
    defaultPort: 80,
    endpointTemplate: 'http://{ip}:{port}/api/play?action={action}&name={period}&message={message}',
    requiresLocalBridge: false,
    setupHint: 'Supports dynamic placeholders: {ip}, {port}, {action}, {period}, {message}, {audioUrl}, {room}, {lang}, {duration}, {volume}.'
  }
];

export interface RoomDto {
  id: string;
  tenantId: string;
  branchId: string;
  branchName?: string;
  roomNumber: string;
  capacity: number;
  floor?: string | null;
  isActive: boolean;
  createdAt: string;
  activeBatchCount: number;
  speakerIp?: string | null;
  speakerPort?: number;
  speakerProtocol?: string;
  speakerEndpointTemplate?: string | null;
}

export interface CreateRoomDto {
  branchId: string;
  roomNumber: string;
  capacity: number;
  floor?: string | null;
  speakerIp?: string | null;
  speakerPort?: number;
  speakerProtocol?: string;
  speakerEndpointTemplate?: string | null;
}

export interface UpdateRoomDto {
  roomNumber: string;
  capacity: number;
  floor?: string | null;
  isActive: boolean;
  speakerIp?: string | null;
  speakerPort?: number;
  speakerProtocol?: string;
  speakerEndpointTemplate?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class RoomService {
  private readonly API_URL = `${environment.apiUrl}/rooms`;

  constructor(private http: HttpClient) {}

  getSpeakerPresets(): Observable<SpeakerProtocolPreset[]> {
    return this.http.get<SpeakerProtocolPreset[]>(`${this.API_URL}/speaker-presets`);
  }

  getBellAudioUrl(bellType: string = 'ElectricGong', durationSeconds: number = 3): string {
    return `${this.API_URL}/bell-audio?bellType=${encodeURIComponent(bellType)}&duration=${Math.max(1, Math.min(10, Math.round(durationSeconds || 3)))}`;
  }

  getRooms(branchId?: string | null): Observable<RoomDto[]> {
    let params = new HttpParams();
    if (branchId) {
      params = params.set('branchId', branchId);
    }
    return this.http.get<RoomDto[]>(this.API_URL, { params });
  }

  getRoomById(id: string): Observable<RoomDto> {
    return this.http.get<RoomDto>(`${this.API_URL}/${id}`);
  }

  createRoom(dto: CreateRoomDto): Observable<RoomDto> {
    return this.http.post<RoomDto>(this.API_URL, dto);
  }

  updateRoom(id: string, dto: UpdateRoomDto): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.API_URL}/${id}`, dto);
  }

  testSpeaker(id: string): Observable<{
    message: string;
    roomNumber: string;
    speakerIp: string;
    speakerPort: number;
    speakerProtocol?: string;
    requiresLocalBridge?: boolean;
    resolvedUrl?: string;
    audioUrl?: string;
  }> {
    return this.http.post<any>(`${this.API_URL}/${id}/test-speaker`, {});
  }

  toggleRoomStatus(id: string): Observable<{ message: string; isActive: boolean }> {
    return this.http.patch<{ message: string; isActive: boolean }>(`${this.API_URL}/${id}/toggle-status`, {});
  }

  deleteRoom(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.API_URL}/${id}`);
  }
}
