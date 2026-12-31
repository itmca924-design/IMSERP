import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface TenantModulesDto {
  hasSchoolModule: boolean;
  hasCoachingModule: boolean;
  hasHostelModule: boolean;
  hasLibraryModule: boolean;
  hasTransportModule: boolean;
  hasOrnamentsModule?: boolean;
}

export interface TenantDto {
  id: string;
  name: string;
  code: string;
  email?: string | null;
  contactPhone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  website?: string | null;
  affiliationNumber?: string | null;
  establishedYear?: string | null;
  profilePhoto?: string | null;
  officialSeal?: string | null;
  digitalSignature?: string | null;
  officialSealsJson?: string | null;
  digitalSignaturesJson?: string | null;
  whatsAppPhoneId?: string | null;
  isActive: boolean;
  createdAt: string;
  studentCount: number;
  batchCount: number;
  hasSchoolModule?: boolean;
  hasCoachingModule?: boolean;
  hasHostelModule?: boolean;
  hasLibraryModule?: boolean;
  hasTransportModule?: boolean;
  hasOrnamentsModule?: boolean;
  licensedModules?: string | null;
  subscriptionPlan?: string;
  subscriptionStatus?: string;
  trialStartDate?: string | null;
  trialEndDate?: string | null;
  paidUntil?: string | null;
  maxStudentsLimit?: number;
  maxBranchesLimit?: number;
  allowMultiBranch?: boolean;
  maxBiometricDevicesLimit?: number;
  allowCustomerBiometricDeviceManage?: boolean;
  upiId?: string | null;
  upiMerchantName?: string | null;
  upiMerchantCode?: string | null;
  upiQrEnabled?: boolean;
  upiAutoVerify?: boolean;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankAccountHolderName?: string | null;
  bankAccountType?: string | null;
  bankBranch?: string | null;
}

export interface CreateBranchItemDto {
  name: string;
  code: string;
  email?: string | null;
  contactPhone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  isMainBranch?: boolean;
}

export interface CreateTenantDto {
  name: string;
  code: string;
  email?: string | null;
  contactPhone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  website?: string | null;
  affiliationNumber?: string | null;
  establishedYear?: string | null;
  profilePhoto?: string | null;
  officialSeal?: string | null;
  digitalSignature?: string | null;
  whatsAppPhoneId?: string | null;
  whatsAppAccessToken?: string | null;
  adminUsername: string;
  adminPassword: string;
  adminFullName: string;
  branches?: CreateBranchItemDto[];
  hasSchoolModule?: boolean;
  hasCoachingModule?: boolean;
  hasHostelModule?: boolean;
  hasLibraryModule?: boolean;
  hasTransportModule?: boolean;
  hasOrnamentsModule?: boolean;
  licensedModules?: string | null;
  subscriptionPlan?: string;
  maxStudentsLimit?: number;
  maxBranchesLimit?: number;
  allowMultiBranch?: boolean;
  maxBiometricDevicesLimit?: number;
  allowCustomerBiometricDeviceManage?: boolean;
}

export interface UpdateTenantDto {
  name: string;
  email?: string | null;
  contactPhone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  website?: string | null;
  affiliationNumber?: string | null;
  establishedYear?: string | null;
  profilePhoto?: string | null;
  officialSeal?: string | null;
  digitalSignature?: string | null;
  officialSealsJson?: string | null;
  digitalSignaturesJson?: string | null;
  whatsAppPhoneId?: string | null;
  whatsAppAccessToken?: string | null;
  hasSchoolModule?: boolean;
  hasCoachingModule?: boolean;
  hasHostelModule?: boolean;
  hasLibraryModule?: boolean;
  hasTransportModule?: boolean;
  hasOrnamentsModule?: boolean;
  licensedModules?: string | null;
  subscriptionPlan?: string;
  subscriptionStatus?: string;
  trialEndDate?: string | null;
  paidUntil?: string | null;
  maxStudentsLimit?: number;
  maxBranchesLimit?: number;
  allowMultiBranch?: boolean;
  maxBiometricDevicesLimit?: number;
  allowCustomerBiometricDeviceManage?: boolean;
  upiId?: string | null;
  upiMerchantName?: string | null;
  upiMerchantCode?: string | null;
  upiQrEnabled?: boolean;
  upiAutoVerify?: boolean;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankAccountHolderName?: string | null;
  bankAccountType?: string | null;
  bankBranch?: string | null;
}

export interface MySubscriptionDto {
  tenantId: string;
  instituteName: string;
  tenantCode: string;
  subscriptionPlan: string;
  subscriptionStatus: string;
  trialStartDate?: string | null;
  trialEndDate?: string | null;
  paidUntil?: string | null;
  trialDaysLeft?: number | null;
  studentCount: number;
  maxStudentsLimit: number;
  branchCount: number;
  maxBranchesLimit: number;
  allowMultiBranch?: boolean;
  hasSchoolModule: boolean;
  hasCoachingModule: boolean;
  hasHostelModule: boolean;
  hasLibraryModule: boolean;
  hasTransportModule: boolean;
  hasOrnamentsModule?: boolean;
  licensedModules?: string | null;
  isSubscriptionExpired?: boolean;
  pricingConfig?: SubscriptionPricingConfig | null;
}

export interface SubscriptionPricingConfig {
  id?: string;
  planCode?: string;
  planName?: string;
  trialDurationDays: number;
  trialFee: number;
  annualOneTimePrice: number;
  monthlyRate: number;
  annualMonthlyTotal: number;
  softwareSetupFee: number;
  maxStudentsLimit?: number;
  maxBranchesLimit?: number;
  allowMultiBranch?: boolean;
  platformUpiId?: string | null;
  platformPayeeName?: string | null;
  platformBankName?: string | null;
  platformBankAccountNumber?: string | null;
  platformBankIfsc?: string | null;
  isActive?: boolean;
  updatedAt?: string;
  updatedBy?: string;
  allowMultiBranchByDefault?: boolean;
}

export interface SubscriptionRenewalRequest {
  id: string;
  tenantId: string;
  tenantCode: string;
  instituteName: string;
  planCode: string;
  billingCycle: 'Annual' | 'Monthly';
  amount: number;
  paymentMode: string;
  utrNumber?: string | null;
  notes?: string | null;
  status: 'Pending' | 'Approved' | 'Rejected';
  requestedAt: string;
  processedAt?: string | null;
  processedBy?: string | null;
  adminRemarks?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class TenantService {
  private readonly API_URL = `${environment.apiUrl}/tenants`;

  constructor(private http: HttpClient) {}

  getAllTenants(): Observable<TenantDto[]> {
    return this.http.get<TenantDto[]>(this.API_URL);
  }

  getCurrentTenant(includeAssets = false): Observable<TenantDto> {
    const query = includeAssets ? '?includeAssets=true' : '';
    return this.http.get<TenantDto>(`${this.API_URL}/current${query}`);
  }

  getTenantById(id: string, skipLoader = false): Observable<TenantDto> {
    return this.http.get<TenantDto>(`${this.API_URL}/${id}`,
      skipLoader ? { headers: { 'X-Skip-Loader': 'true' } } : undefined
    );
  }

  getMySubscription(tenantId?: string): Observable<MySubscriptionDto> {
    const params = tenantId ? `?tenantId=${tenantId}` : '';
    return this.http.get<MySubscriptionDto>(`${this.API_URL}/my-subscription${params}`);
  }

  getSubscriptionPricingConfig(): Observable<SubscriptionPricingConfig> {
    return this.http.get<SubscriptionPricingConfig>(`${environment.apiUrl}/subscription/pricing-config`, {
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  updateSubscriptionPricingConfig(dto: Partial<SubscriptionPricingConfig>): Observable<any> {
    return this.http.put(`${environment.apiUrl}/subscription/pricing-config`, dto);
  }

  submitSubscriptionRenewalRequest(dto: {
    billingCycle: string;
    amount: number;
    paymentMode?: string;
    utrNumber?: string;
    notes?: string;
  }): Observable<any> {
    return this.http.post(`${environment.apiUrl}/subscription/renewal-request`, dto);
  }

  getSubscriptionRenewalRequests(status?: string): Observable<SubscriptionRenewalRequest[]> {
    let params: any = {};
    if (status) params.status = status;
    return this.http.get<SubscriptionRenewalRequest[]>(`${environment.apiUrl}/subscription/renewal-requests`, { params });
  }

  approveSubscriptionRenewalRequest(id: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/subscription/renewal-requests/${id}/approve`, {});
  }

  rejectSubscriptionRenewalRequest(id: string, remarks?: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/subscription/renewal-requests/${id}/reject`, { remarks });
  }

  extendSubscription(id: string, dto: {
    daysToAdd?: number;
    newEndDate?: string;
    newPlan?: string;
    newStatus?: string;
    maxStudentsLimit?: number;
    maxBranchesLimit?: number;
    allowMultiBranch?: boolean;
  }): Observable<any> {
    return this.http.post(`${this.API_URL}/${id}/extend-subscription`, dto);
  }

  createTenant(dto: CreateTenantDto): Observable<TenantDto> {
    return this.http.post<TenantDto>(this.API_URL, dto);
  }

  updateTenant(id: string, dto: UpdateTenantDto): Observable<any> {
    return this.http.put(`${this.API_URL}/${id}`, dto);
  }

  updateTenantModules(id: string, dto: TenantModulesDto): Observable<any> {
    return this.http.put(`${this.API_URL}/${id}/modules`, dto);
  }

  toggleTenantStatus(id: string): Observable<any> {
    return this.http.patch(`${this.API_URL}/${id}/toggle-status`, {});
  }

  uploadTenantAsset(data: { assetType: 'seal' | 'signature'; imageData: string; title: string; signatoryName?: string; setAsDefault?: boolean }): Observable<any> {
    return this.http.post<any>(`${this.API_URL}/assets/upload`, data);
  }

  setDefaultTenantAsset(assetType: 'seal' | 'signature', assetId: string): Observable<any> {
    return this.http.post<any>(`${this.API_URL}/assets/set-default`, { assetType, assetId });
  }

  deleteTenantAsset(assetType: 'seal' | 'signature', assetId: string): Observable<any> {
    return this.http.delete<any>(`${this.API_URL}/assets/${assetType}/${assetId}`);
  }

  getWhatsAppAutomation(tenantId: string, skipLoader = false): Observable<TenantWhatsAppAutomationDto> {
    return this.http.get<TenantWhatsAppAutomationDto>(
      `${this.API_URL}/${tenantId}/whatsapp-automation`,
      skipLoader ? { headers: { 'X-Skip-Loader': 'true' } } : undefined
    );
  }

  updateWhatsAppAutomation(tenantId: string, dto: UpdateTenantWhatsAppAutomationDto): Observable<TenantWhatsAppAutomationDto> {
    return this.http.put<TenantWhatsAppAutomationDto>(`${this.API_URL}/${tenantId}/whatsapp-automation`, dto);
  }
}

export interface TenantWhatsAppAutomationDto {
  tenantId: string;
  whatsAppPhoneNumberId?: string | null;
  whatsAppBusinessAccountId?: string | null;
  whatsAppCloudApiToken?: string | null;
  hasPermanentToken: boolean;
  feeDueRemindersEnabled: boolean;
  feeDueVoiceNoteEnabled: boolean;
  feeDueReminderStartDay: number;
  feeDueReminderEndDay: number;
  feeDueReminderStartTime?: string;
  feeDueReminderEndTime?: string;
  feeDueReminderFrequencyMode?: string;
  whatsAppDailyMessageLimit: number;
  whatsAppFeeReminderTemplateName?: string | null;
  whatsAppFeeReminderTemplateLanguage: string;
  sentLast24Hours: number;
  whatsAppFeeReceiptsEnabled: boolean;
  dailyAbsenteeAlertEnabled: boolean;
  whatsAppAbsentAlertTemplateName?: string | null;
  whatsAppAbsentAlertTemplateLanguage: string;
  whatsAppFeeReceiptTemplateName?: string | null;
  whatsAppFeeReceiptTemplateLanguage: string;
  skipSundaysForWhatsApp?: boolean;
  whatsAppFeeReceiptLinkTemplateName?: string | null;
  whatsAppFeeReceiptLinkTemplateLanguage?: string;
  whatsAppFeeDueVoiceTemplateName?: string | null;
  whatsAppFeeDueVoiceTemplateLanguage?: string;
  whatsAppAutoPilotInvoiceTemplateName?: string | null;
  whatsAppAutoPilotInvoiceTemplateLanguage?: string;
  whatsAppFeeReceiptLinkEnabled?: boolean;
  whatsAppAutoPilotInvoiceAlertEnabled?: boolean;
  whatsAppDemandBillOnPrintEnabled?: boolean;
  whatsAppDemandBillTemplateName?: string | null;
  whatsAppDemandBillTemplateLanguage?: string;
}

export interface UpdateTenantWhatsAppAutomationDto {
  whatsAppPhoneNumberId?: string | null;
  whatsAppBusinessAccountId?: string | null;
  whatsAppCloudApiToken?: string | null;
  feeDueRemindersEnabled: boolean;
  feeDueVoiceNoteEnabled: boolean;
  feeDueReminderStartDay: number;
  feeDueReminderEndDay: number;
  feeDueReminderStartTime?: string | null;
  feeDueReminderEndTime?: string | null;
  feeDueReminderFrequencyMode?: string | null;
  whatsAppDailyMessageLimit: number;
  whatsAppFeeReminderTemplateName?: string | null;
  whatsAppFeeReminderTemplateLanguage?: string | null;
  whatsAppFeeReceiptsEnabled: boolean;
  dailyAbsenteeAlertEnabled: boolean;
  whatsAppAbsentAlertTemplateName?: string | null;
  whatsAppAbsentAlertTemplateLanguage?: string | null;
  whatsAppFeeReceiptTemplateName?: string | null;
  whatsAppFeeReceiptTemplateLanguage?: string | null;
  skipSundaysForWhatsApp?: boolean;
  whatsAppFeeReceiptLinkTemplateName?: string | null;
  whatsAppFeeReceiptLinkTemplateLanguage?: string | null;
  whatsAppFeeDueVoiceTemplateName?: string | null;
  whatsAppFeeDueVoiceTemplateLanguage?: string | null;
  whatsAppAutoPilotInvoiceTemplateName?: string | null;
  whatsAppAutoPilotInvoiceTemplateLanguage?: string | null;
  whatsAppFeeReceiptLinkEnabled?: boolean;
  whatsAppAutoPilotInvoiceAlertEnabled?: boolean;
  whatsAppDemandBillOnPrintEnabled?: boolean;
  whatsAppDemandBillTemplateName?: string | null;
  whatsAppDemandBillTemplateLanguage?: string | null;
}
