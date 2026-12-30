/**
 * Offer letters, joining/leaving checklists and the organisation chart.
 *
 * One module for the three because each is small and they arrived together; the server keeps
 * them in separate route files.
 */
import { api } from './api';

// ---------------------------------------------------------------------------
// Offer letters
// ---------------------------------------------------------------------------

export type OfferStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'withdrawn';
export type OfferDisplayStatus = OfferStatus | 'expired';

export interface OfferTemplate {
  id: number;
  name: string;
  subject: string;
  body: string;
  active: boolean;
  updatedAt: string;
}

export interface OfferTemplateInput {
  name: string;
  subject: string;
  body: string;
  active: boolean;
}

export interface OfferLetter {
  id: number;
  letterNo: string;
  applicantId: number | null;
  templateId: number | null;
  departmentId: number | null;
  candidateName: string;
  candidateEmail: string | null;
  position: string;
  offeredSalary: number;
  startDate: string;
  expiresOn: string;
  subject: string;
  body: string;
  status: OfferStatus;
  displayStatus: OfferDisplayStatus;
  hasLink: boolean;
  sentAt: string | null;
  sentTo: string | null;
  respondedAt: string | null;
  responseNote: string | null;
  withdrawnAt: string | null;
  createdAt: string;
  department: { id: number; name: string } | null;
  applicant: { id: number; applicantNo: string; fullName: string; status: string } | null;
  template: { id: number; name: string } | null;
}

export interface OfferLetterDetail extends OfferLetter {
  rendered: { subject: string; body: string };
}

export interface OfferLetterInput {
  applicantId?: number | null;
  templateId?: number | null;
  departmentId?: number | null;
  candidateName: string;
  candidateEmail?: string | null;
  position: string;
  offeredSalary: number;
  startDate: string;
  expiresOn: string;
  subject?: string;
  body?: string;
}

export interface OfferCandidate {
  id: number;
  applicantNo: string;
  fullName: string;
  email: string | null;
  status: string;
  posting: {
    title: string;
    salaryMin: string | null;
    department: { id: number; name: string } | null;
  };
}

/** What the candidate's link shows. */
export type PublicOffer =
  | { state: 'withdrawn' | 'expired' | 'notSent'; organisation: string; letterNo: string }
  | {
      state: 'open' | 'accepted' | 'declined';
      organisation: string;
      letterNo: string;
      candidateName: string;
      position: string;
      department: string | null;
      offeredSalary: number;
      startDate: string;
      expiresOn: string;
      respondedAt: string | null;
      subject: string;
      body: string;
    };

export const offerApi = {
  templates: () =>
    api.get<{
      items: OfferTemplate[];
      placeholders: string[];
      starter: { name: string; subject: string; body: string };
    }>('/api/hr/offer-templates'),
  createTemplate: (body: OfferTemplateInput) => api.post<OfferTemplate>('/api/hr/offer-templates', body),
  updateTemplate: (id: number, body: OfferTemplateInput) =>
    api.put<OfferTemplate>(`/api/hr/offer-templates/${id}`, body),
  deleteTemplate: (id: number) => api.delete<{ ok: true }>(`/api/hr/offer-templates/${id}`),

  list: (query: { search?: string; status?: OfferDisplayStatus }) => {
    const params = new URLSearchParams();
    if (query.search) params.set('search', query.search);
    if (query.status) params.set('status', query.status);
    return api.get<{ items: OfferLetter[]; counts: Partial<Record<OfferDisplayStatus, number>> }>(
      `/api/hr/offer-letters?${params.toString()}`,
    );
  },
  candidates: (search: string) =>
    api.get<{ items: OfferCandidate[] }>(`/api/hr/offer-letters/candidates?search=${encodeURIComponent(search)}`),
  get: (id: number) => api.get<OfferLetterDetail>(`/api/hr/offer-letters/${id}`),
  create: (body: OfferLetterInput) => api.post<{ id: number; letterNo: string }>('/api/hr/offer-letters', body),
  update: (id: number, body: OfferLetterInput) => api.put<{ ok: true }>(`/api/hr/offer-letters/${id}`, body),
  remove: (id: number) => api.delete<{ ok: true }>(`/api/hr/offer-letters/${id}`),
  send: (id: number, channel: 'email' | 'manual') =>
    api.post<{ ok: true; channel: 'email' | 'manual'; link?: string }>(`/api/hr/offer-letters/${id}/send`, {
      channel,
    }),
  withdraw: (id: number, reason?: string) =>
    api.post<{ ok: true }>(`/api/hr/offer-letters/${id}/withdraw`, reason ? { reason } : {}),
  pdfUrl: (id: number) => `/api/hr/offer-letters/${id}/pdf`,

  publicView: (token: string) => api.get<PublicOffer>(`/api/tawaran/${encodeURIComponent(token)}`),
  publicAnswer: (token: string, answer: 'accept' | 'decline', note?: string) =>
    api.post<{ ok: true; state: 'accepted' | 'declined' }>(`/api/tawaran/${encodeURIComponent(token)}/jawapan`, {
      answer,
      ...(note ? { note } : {}),
    }),
  publicPdfUrl: (token: string) => `/api/tawaran/${encodeURIComponent(token)}/pdf`,
};
