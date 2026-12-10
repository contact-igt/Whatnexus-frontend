"use client"
import { useState, useEffect, useMemo } from 'react';
import { useTheme } from '@/hooks/useTheme';
import { Template, TemplateCategory, TemplateFormData, TemplateStatus, TemplateType, HeaderType, InteractiveActionType } from './templateTypes';
import { TemplateListPage } from './templateListPage';
import { TemplateFormPage } from './templateFormPage';
import { TemplatePreviewModal } from './templatePreviewModal';
import { TemplateCategoryWarningModal, type TemplateCategoryWarning } from './templateCategoryWarningModal';
import { toast } from '@/lib/toast';
import { useCreateTemplateMutation, useGetAllTemplateQuery, useGetTemplateByIdQuery, usePermanentDeleteTemplateMutation, useResubmitTemplateMutation, useSoftDeleteTemplateMutation, useSubmitTemplateMutation, useSyncAllTemplateMutation, useSyncTemplateByIdMutation, useUpdateTemplateMutation, useGetDeletedTemplatesQuery, useRestoreTemplateMutation, normalizeDeletedTemplates } from '@/hooks/useTemplateQuery';
import { useAuth } from '@/redux/selectors/auth/authSelector';
import { WhatsAppConnectionPlaceholder } from '../whatsappConfiguration/whatsappConnectionPlaceholder';
import { generateId, normalizePhoneCTAValue } from './templateUtils';

// const SAMPLE_TEMPLATES: Template[] = [
//     {
//         id: '1',
//         name: 'appointment_reminder',
//         category: 'UTILITY',
//         language: 'English',
//         status: 'Approved',
//         type: 'TEXT',
//         health: 'High',
//         content: 'Hello {{1}}, this is a reminder for your appointment with Dr. {{2}} on {{3}} at {{4}}. Please arrive 15 minutes early.',
//         footer: 'Powered by WhatsNexus',
//         variables: { '1': 'John Doe', '2': 'Dr. Smith', '3': '19th June 2025', '4': '10 AM IST' },
//         interactiveActions: 'QuickReplies',
//         quickReplies: ['Confirm', 'Reschedule', 'Cancel'],
//         createdAt: '2026-01-10T10:00:00Z',
//     },
//     {
//         id: '2',
//         name: 'lab_results_ready',
//         category: 'UTILITY',
//         language: 'English',
//         status: 'Approved',
//         type: 'TEXT',
//         health: 'High',
//         content: 'Dear {{1}}, your lab results are now available. Please visit our clinic or check your patient portal to view them.',
//         variables: { '1': 'Patient Name' },
//         interactiveActions: 'CTA',
//         ctaButtons: [
//             { id: '1', type: 'URL', label: 'View Results', value: 'https://portal.example.com' }
//         ],
//         createdAt: '2026-01-09T10:00:00Z',
//     },
//     {
//         id: '3',
//         name: 'health_checkup_offer',
//         category: 'MARKETING',
//         language: 'English',
//         status: 'Pending',
//         type: 'IMAGE',
//         health: 'Medium',
//         content: 'Hi {{1}}, get *20% off* on your annual health checkup this month! Book now and prioritize your health. Limited time offer.',
//         variables: { '1': 'Customer Name' },
//         interactiveActions: 'All',
//         ctaButtons: [
//             { id: '1', type: 'URL', label: 'Book Now', value: 'https://booking.example.com' },
//             { id: '2', type: 'PHONE', label: 'Call Us', value: '+1234567890' }
//         ],
//         quickReplies: ['Interested', 'Not Interested'],
//         createdAt: '2026-01-08T10:00:00Z',
//     },
//     {
//         id: '4',
//         name: 'prescription_reminder',
//         category: 'UTILITY',
//         language: 'English',
//         status: 'Draft',
//         type: 'TEXT',
//         health: 'Low',
//         content: 'Dear {{1}}, your prescription for {{2}} is ready for pickup at {{3}}. Valid until {{4}}.',
//         variables: { '1': 'Patient', '2': 'Medicine', '3': 'Pharmacy', '4': 'Date' },
//         interactiveActions: 'None',
//         createdAt: '2026-01-07T10:00:00Z',
//     },
//     {
//         id: '5',
//         name: 'otp_verification',
//         category: 'AUTHENTICATION',
//         language: 'English',
//         status: 'Approved',
//         type: 'TEXT',
//         health: 'High',
//         content: 'Your OTP for verification is *{{1}}*. This code will expire in {{2}} minutes. Do not share this code with anyone.',
//         variables: { '1': '123456', '2': '5' },
//         interactiveActions: 'CTA',
//         ctaButtons: [
//             { id: '1', type: 'COPY_CODE', label: 'Copy Code', value: '{{1}}' }
//         ],
//         createdAt: '2026-01-06T10:00:00Z',
//     },
// ];

type ViewMode = 'list' | 'create' | 'edit' | 'view';
type TemplateComponent = Record<string, any>;
type PendingCategoryWarning = { template_id: string; action: 'submit' | 'resubmit'; warning: TemplateCategoryWarning };

export const TemplateView = () => {
    const { user, whatsappApiDetails } = useAuth();
    const { isDarkMode } = useTheme();
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    // const [templates, setTemplates] = useState<Template[]>(SAMPLE_TEMPLATES);
    const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
    const [previewTemplate, setPreviewTemplate] = useState<Template | null>(null);
    const [editTemplateById, setEditTemplateById] = useState<Template | null>(null);
    const [prefillData, setPrefillData] = useState<Partial<TemplateFormData> | undefined>(undefined);
    const [formKey, setFormKey] = useState(0);
    const [categoryWarning, setCategoryWarning] = useState<PendingCategoryWarning | null>(null);
    const { data: templateData, isLoading: templateDataLoading } = useGetAllTemplateQuery();
    // Keep edit and preview as separate queries so they never share stale data.
    // Previously both were combined with `||` which caused the preview modal to always
    // show the last-edited template instead of the clicked one.
    const { data: editTemplateDataById, isPending: getTemplateByIdLoading } = useGetTemplateByIdQuery(editTemplateById ?? null);
    const { data: previewTemplateDataById } = useGetTemplateByIdQuery(previewTemplate?.template_id ?? null);
    const { mutate: createTemplateMutate, isPending: createTemplateLoading } = useCreateTemplateMutation();
    const { mutate: updateTemplateMutate, isPending: updateTemplateLoading } = useUpdateTemplateMutation();
    const { mutate: submitTemplateMutate, isPending: submitTemplateLoading } = useSubmitTemplateMutation();
    const { mutate: syncTemplateByIdMutate, isPending: syncTemplateLoading } = useSyncTemplateByIdMutation();
    const { mutate: syncAllTemplatesMutate, isPending: syncAllTemplatesLoading } = useSyncAllTemplateMutation();
    const { mutate: softDeleteTemplateMutate, isPending: softDeleteTemplateLoading } = useSoftDeleteTemplateMutation();
    const { mutate: permanentDeleteTemplateMutate, isPending: permanentDeleteTemplateLoading } = usePermanentDeleteTemplateMutation();
    const { data: deletedTemplateData } = useGetDeletedTemplatesQuery();
    const { mutate: reSubmitTemplateMutate, isPending: reSubmitTemplateLoading } = useResubmitTemplateMutation();
    const { mutate: restoreTemplateMutate, isPending: restoreTemplateLoading } = useRestoreTemplateMutation();
    const handleCreateNew = () => {
        setSelectedTemplate(null);
        setEditTemplateById(null);
        setPreviewTemplate(null);
        setPrefillData(undefined);
        setFormKey(k => k + 1);
        setViewMode('create');
    };

    const handleDuplicate = () => {
        if (!initialData) return;
        const dup: Partial<TemplateFormData> = {
            ...initialData,
            name: `copy_of_${initialData.name || 'template'}`,
            status: undefined,
            updated_at: undefined,
            previous_content: '', // new template — no previous Meta submission
        };
        setPrefillData(dup);
        setEditTemplateById(null);
        setFormKey(k => k + 1);
        setViewMode('create');
    };

    const handleEdit = (template: any) => {
        setEditTemplateById(template?.template_id);
        setFormKey(k => k + 1);
        setViewMode('edit');
    };

    const handleView = (template: any) => {
        setPreviewTemplate(template);
    };

    const handleClosePreview = () => {
        setPreviewTemplate(null);
    };

    const handleSubmitTemplate = (template_id: string) => {
        submitTemplateMutate({ template_id }, {
            onSuccess: () => {
                toast.success('Template submitted successfully');
            },
            onError: (error: any) => {
                if (error?.response?.data?.error_code === 'TEMPLATE_CATEGORY_MISMATCH_WARNING') {
                    setCategoryWarning({ template_id, action: 'submit', warning: error.response.data.category_warning || { message: error.response.data.message } });
                    return;
                }
                toast.error(error?.response?.data?.message || error?.message || 'Template submission failed!');
            }
        });
    }

    const handleResubmitTemplate = (template_id: string) => {
        reSubmitTemplateMutate({ template_id }, {
            onError: (error: any) => {
                if (error?.response?.data?.error_code === 'TEMPLATE_CATEGORY_MISMATCH_WARNING') {
                    setCategoryWarning({ template_id, action: 'resubmit', warning: error.response.data.category_warning || { message: error.response.data.message } });
                    return;
                }
                toast.error(error?.response?.data?.message || error?.message || 'Template resubmission failed!');
            }
        });
    }
    const handleSyncTemplate = (template_id: string) => {
        syncTemplateByIdMutate(template_id, {
            onSuccess: () => {
                toast.success('Template synced successfully');
            },
            onError: (error: any) => {
                toast.error(error?.response?.data?.message || error?.message || 'Template sync failed!');
            }
        });
    }
    const handleSoftDelete = (templateId: string) => {
        softDeleteTemplateMutate(templateId);
        // if (confirm('Are you sure you want to delete this template?')) {
        //     setTemplates(templates.filter(t => t.id !== templateId));
        //     toast.success('Template deleted successfully');
        // }
    };

    const handlePermanentDelete = (templateId: string) => {
        permanentDeleteTemplateMutate(templateId);
    }

    const handleRestore = (templateId: string) => {
        restoreTemplateMutate(templateId, {
            onSuccess: () => {
                // Sync with Meta after restore to get the actual current status
                // (approved / pending / draft — whatever Meta has for this template)
                syncTemplateByIdMutate(templateId);
            },
            onError: (error: any) => {
                toast.error(error?.response?.data?.message || error?.message || 'Template restoration failed!');
            }
        });
    }

    const handleSync = () => {
        syncAllTemplatesMutate(undefined, {
            onSuccess: () => {
                toast.success('Templates synced successfully');
            },
            onError: (error: any) => {
                toast.error(error?.response?.data?.message || error?.message || 'Template sync failed!');
            }
        });
    };

    const handleBack = () => {
        setViewMode('list');
        setSelectedTemplate(null);
        setEditTemplateById(null);
        setPrefillData(undefined);
    };

    const handleSave = (formData: TemplateFormData) => {
        if (viewMode === 'edit' && editTemplateById) {
            updateTemplateMutate({ templateId: editTemplateById, data: formData }, {
                onSuccess: () => {
                    setViewMode('list');
                    toast.success('Template updated successfully!');
                    setEditTemplateById(null);
                },

            });
        } else {
            createTemplateMutate((formData), {
                onSuccess: () => {
                    handleBack();
                }
            })
        }
    };

    const selectedTemplateData = editTemplateDataById?.data;
    const initialData: TemplateFormData | undefined = useMemo(() => {
        if (!selectedTemplateData) return undefined;
        const components: TemplateComponent[] = Array.isArray(selectedTemplateData.components) ? selectedTemplateData.components : [];
        const findComponent = (componentType: string) => components.find((component) => {
            const storedType = String(component.component_type || component.type || '').toLowerCase();
            return storedType === componentType;
        });
        const getComponentText = (component?: TemplateComponent) => {
            const value = component?.text_content || component?.text || component?.content || component?.body || component?.body_text;
            return typeof value === 'string' ? value : '';
        };

        // Derive the correct template type from the header component when it's a media type.
        // The backend may store template_type as "text" even when there's an image/video/document header.
        const headerComp = findComponent("header");
        const bodyComp = findComponent("body");
        const footerComp = findComponent("footer");
        const headerFormat = (headerComp?.header_format || '').toUpperCase(); // e.g. "IMAGE", "VIDEO", "DOCUMENT", "TEXT", ""
        const MEDIA_TYPES = ['IMAGE', 'VIDEO', 'DOCUMENT'];

        // If header has a media type, use it as the definitive templateType; otherwise fall back to backend value
        const derivedType = MEDIA_TYPES.includes(headerFormat)
            ? headerFormat  // e.g. "IMAGE"
            : ((selectedTemplateData.template_type || 'TEXT').toUpperCase());

        const derivedHeaderType = headerFormat || 'NONE'; // "IMAGE" | "VIDEO" | "DOCUMENT" | "TEXT" | "NONE"

        // Derive headerValue: media types use media_url; text header uses text_content
        const derivedHeaderValue = (() => {
            if (!headerComp) return '';
            const MEDIA_TYPES = ['IMAGE', 'VIDEO', 'DOCUMENT'];
            if (MEDIA_TYPES.includes(headerFormat)) {
                // Prefer Cloudinary/direct URL; fall back to Meta's example.header_handle,
                // then media_handle so the preview panel shows the placeholder for gallery assets.
                return (
                    headerComp.media_url ||
                    headerComp.url ||
                    headerComp.example?.header_handle?.[0] ||
                    headerComp.media_handle ||
                    headerComp.text_content ||
                    ''
                );
            }
            return (headerComp.text_content || '');
        })();

        return {
            category: selectedTemplateData.category,
            language: selectedTemplateData.language,
            name: selectedTemplateData.template_name || selectedTemplateData.name,
            type: derivedType as TemplateType,
            status: selectedTemplateData.status,
            headerType: derivedHeaderType as HeaderType,
            headerValue: derivedHeaderValue,
            headerMediaAssetId: selectedTemplateData.media_asset_id || headerComp?.media_asset_id || undefined,
            headerMediaHandle: selectedTemplateData.media_handle || headerComp?.media_handle || headerComp?.example?.header_handle?.[0] || undefined,
            headerMediaFileName: selectedTemplateData.file_name || headerComp?.asset_file_name || headerComp?.file_name || headerComp?.filename || undefined,
            updated_at: selectedTemplateData.updated_at || undefined,
            last_edited_at: selectedTemplateData.last_edited_at ?? null,
            edit_period_start: selectedTemplateData.edit_period_start ?? null,
            edit_count_30d: selectedTemplateData.edit_count_30d ?? 0,
            rejection_reason: selectedTemplateData.rejection_reason ?? null,

            // Handle Content (Body)
            content: getComponentText(bodyComp) || selectedTemplateData.content || selectedTemplateData.description || '',

            // Handle Footer
            footer: getComponentText(footerComp),
            previous_content: getComponentText(bodyComp) || selectedTemplateData.content || selectedTemplateData.description || '',
            variables: selectedTemplateData.variables,

            // Handle Buttons
            ...((() => {
                const buttonsComp = findComponent("buttons");
                const rawButtons = buttonsComp?.text_content || buttonsComp?.buttons || null;

                if (buttonsComp && rawButtons) {
                    try {
                        const buttons = typeof rawButtons === 'string' ? JSON.parse(rawButtons) : rawButtons;
                        const ctaButtons = buttons.filter((b: any) =>
                            ['URL', 'PHONE', 'COPY_CODE', 'PHONE_NUMBER'].includes((b.type || '').toUpperCase())
                        );
                        const quickReplies = buttons
                            .filter((b: any) => (b.type || '').toUpperCase() === 'QUICK_REPLY')
                            .map((b: any) => b.text || b.label);

                        // Normalize types
                        const normalizedCTA = ctaButtons.map((b: any) => {
                            const upperType = (b.type || '').toUpperCase();
                            const isPhone = upperType === 'PHONE_NUMBER' || upperType === 'PHONE';
                            const normalizedType = isPhone ? 'PHONE' : upperType;

                            const value = (() => {
                                // Collect raw value — cover all API field name variants
                                let val = (isPhone
                                    ? (b.phone_number || b.phoneNumber || b.phone || b.value || b.example || '')
                                    : (b.url || b.value || b.example || '')) as string;

                                if (isPhone && val) {
                                    if (!val.startsWith('+')) val = '+' + val;
                                    val = normalizePhoneCTAValue(val);
                                }
                                return val;
                            })();

                            return {
                                id: generateId(),
                                type: normalizedType,
                                label: b.text || b.label || (upperType === 'COPY_CODE' ? 'Copy Code' : 'Button'),
                                value,
                            };
                        });

                        return {
                            interactiveActions: (normalizedCTA.length > 0 && quickReplies.length > 0 ? 'All' : normalizedCTA.length > 0 ? 'CTA' : quickReplies.length > 0 ? 'QuickReplies' : 'None') as InteractiveActionType,
                            ctaButtons: normalizedCTA,
                            quickReplies: quickReplies
                        };
                    } catch (e) {
                        return { interactiveActions: 'None' as InteractiveActionType, ctaButtons: [], quickReplies: [] };
                    }
                }
                return { interactiveActions: 'None' as InteractiveActionType, ctaButtons: [], quickReplies: [] };
            })()),

            // Handle Carousel
            ...((() => {
                const carouselComp = findComponent("carousel");
                if (carouselComp && carouselComp.text_content) {
                    try {
                        const carousel = typeof carouselComp.text_content === 'string' ? JSON.parse(carouselComp.text_content) : carouselComp.text_content;
                        if (carousel.cards && Array.isArray(carousel.cards)) {
                            const carouselCards = carousel.cards.map((card: any) => {
                                // Find components within the card. These follow Meta structure (HEADER, BODY, BUTTONS)
                                const header = card.components?.find((c: any) => c.type === 'HEADER');
                                const body = card.components?.find((c: any) => c.type === 'BODY');
                                const buttonsComp = card.components?.find((c: any) => c.type === 'BUTTONS');

                                return {
                                    id: generateId(),
                                    mediaType: (header?.format || 'IMAGE').toUpperCase(),
                                    // Handle both our internal 'media_url' and Meta's 'example.header_handle'
                                    mediaUrl: header?.media_url || header?.example?.header_handle?.[0] || '',
                                    bodyText: body?.text || '',
                                    buttons: (buttonsComp?.buttons || []).map((b: any) => ({
                                        id: generateId(),
                                        type: b.type === 'PHONE_NUMBER' ? 'PHONE' : b.type,
                                        label: b.text || b.label || 'Button',
                                        value: (b.type === 'PHONE_NUMBER' || b.type === 'PHONE')
                                            ? normalizePhoneCTAValue(b.url || b.phone_number || b.value || '')
                                            : (b.url || b.phone_number || b.value || '')
                                    }))
                                };
                            });

                            return {
                                carouselCards,
                                carouselMediaType: (carouselCards[0]?.mediaType || 'IMAGE') as 'IMAGE' | 'VIDEO',
                                // If carousel has buttons, extract them from the first card to use as "common" buttons in form
                                ctaButtons: carouselCards[0]?.buttons || []
                            };
                        }
                    } catch (e) {
                        console.error("Failed to parse carousel json", e);
                    }
                }
                return {};
            })())
        };
    }, [selectedTemplateData]);

    if (whatsappApiDetails?.status !== 'active') {
        return <WhatsAppConnectionPlaceholder />;
    }

    // Render based on view mode
    if (viewMode === 'create' || viewMode === 'edit' || viewMode === 'view') {

        return (
            <TemplateFormPage
                key={formKey}
                templateId={viewMode !== 'create' ? selectedTemplateData?.template_id : undefined}
                initialData={viewMode === 'create' ? prefillData : initialData}
                onBack={handleBack}
                onSave={handleSave}
                isViewMode={viewMode === 'view'}
                isSaving={createTemplateLoading || updateTemplateLoading}
                onDuplicate={handleDuplicate}
            />
        );
    }

    return (
        <>
            <TemplateListPage
                isDarkMode={isDarkMode}
                templates={templateData?.data || []}
                deletedTemplates={normalizeDeletedTemplates(deletedTemplateData)}
                onCreateNew={handleCreateNew}
                onEdit={handleEdit}
                isLoading={templateDataLoading || submitTemplateLoading || reSubmitTemplateLoading || syncTemplateLoading || softDeleteTemplateLoading || permanentDeleteTemplateLoading || syncAllTemplatesLoading || restoreTemplateLoading}
                onSyncTemplate={handleSyncTemplate}
                onSubmitTemplate={handleSubmitTemplate}
                onResubmitTemplate={handleResubmitTemplate}
                onView={handleView}
                onSoftDelete={handleSoftDelete}
                onPermanentDelete={handlePermanentDelete}
                onRestore={handleRestore}
                onSync={handleSync}
            />

            {categoryWarning && (
                <TemplateCategoryWarningModal
                    warning={categoryWarning.warning}
                    action={categoryWarning.action}
                    isDarkMode={isDarkMode}
                    onCancel={() => setCategoryWarning(null)}
                    onContinue={() => {
                        const pending = categoryWarning;
                        setCategoryWarning(null);
                        if (pending.action === 'submit') submitTemplateMutate({ template_id: pending.template_id, allowCategoryMismatch: true });
                        else reSubmitTemplateMutate({ template_id: pending.template_id, allowCategoryMismatch: true });
                    }}
                />
            )}

            {/* Preview Modal */}
            {previewTemplate && (
                <TemplatePreviewModal
                    template={previewTemplateDataById?.data || previewTemplate}
                    isDarkMode={isDarkMode}
                    onClose={handleClosePreview}
                />
            )}
        </>
    );
};
