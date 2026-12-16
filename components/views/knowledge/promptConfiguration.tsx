
"use client";

import { useEffect, useRef, useState, useMemo } from 'react';
import { Upload, FileText, FileUp, Loader2, Trash2 } from 'lucide-react';
import { GlassCard } from "@/components/ui/glassCard";
import { cn } from "@/lib/utils";
import { ActionMenu } from "@/components/ui/actionMenu";
import { useGetPromptConfigurationQuery, useActivatePromptMutation, useCreatePromptMutation, useDeletedPromptList, useAcknowledgePromptReviewMutation } from '@/hooks/usePromptQuery';
import { useGetTenantSettingsQuery, useUpdateTenantAiSettingsMutation } from '@/hooks/useTenantSettingsQuery';
import { toast } from "@/lib/toast";
import { useAuth } from '@/redux/selectors/auth/authSelector';
import { Pagination } from '@/components/ui/pagination';

interface PromptConfigurationProps {
    isDarkMode: boolean;
    setSelectedItem: any;
    isDragging: boolean;
    uploadedData: any;
    setUploadedData: any;
    setIsDragging: any;
    handleDragEnter: any;
    handleDragOver: any;
    handleDragLeave: any;
    handleDrop: any;
    handleUploadFile: any;
    handleDeleteClick: any;
    handlePermanentDeleteClick: any;
    handleRestore: any;
    handleEdit: any;
    handleView: any;
    uploading: boolean;
}

type TabType = 'data-sources' | 'prompts';
interface PromptItem {
    id: string;
    aiName: string;
    type: 'text' | 'file';
    content: string;
    fileObj?: File;
    createdAt: Date;
}

const formatDate = (dateString: string) => {
    if (!dateString) return "";
    const date = new Date(dateString);

    return date.toLocaleDateString("en-IN", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
};

export const PromptConfiguration = ({ isDarkMode, setSelectedItem, isDragging, uploadedData, setUploadedData, setIsDragging, handleDragEnter, handleDragOver, handleDragLeave, handleDrop, handleUploadFile, handleDeleteClick, handlePermanentDeleteClick, handleRestore, handleEdit, handleView, uploading }: PromptConfigurationProps) => {
    const fileRef = useRef<HTMLInputElement>(null);
    const { user } = useAuth();
    const [inputType, setInputType] = useState<'text' | 'file'>('text');
    const [error, setError] = useState({
        aiName: "",
        promptText: "",
        selectFile: "",
    })
    const [inputValue, setInputValue] = useState({
        aiName: "",
        promptText: "",
    })
    const [isUploading, setIsUploading] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const { data: promptsData, isLoading: isPromptsLoading, isError } = useGetPromptConfigurationQuery();
    const { mutate: acknowledgePromptReview, isPending: isAcknowledgingReview } = useAcknowledgePromptReviewMutation();
    const promptReviewRequired = promptsData?.data?.prompt_review?.required === true;
    const { data: promptsDeletedData, isLoading: isPromptsDeletedLoading, isError: isPromptsDeletedError } = useDeletedPromptList();
    const { mutate: createPromptMutate, isPending: isCreatePromptPending } = useCreatePromptMutation();
    const { mutate: activatePromptMutate, isPending: isActivatePromptPending } = useActivatePromptMutation();
    const { data: tenantSettingsData } = useGetTenantSettingsQuery();
    const { mutate: updateTenantAiSettings, isPending: isAppointmentPromptSaving } = useUpdateTenantAiSettingsMutation();
    const [appointmentBookingPrompt, setAppointmentBookingPrompt] = useState("");
    const [isAppointmentPromptDirty, setIsAppointmentPromptDirty] = useState(false);

    const tenantAiSettings = tenantSettingsData?.data?.ai_settings || {};
    const showAppointmentBookingPrompt =
        tenantAiSettings?.appointment_booking_type === 'ai_agent';

    useEffect(() => {
        if (isAppointmentPromptDirty) return;
        setAppointmentBookingPrompt(tenantAiSettings?.appointment_booking_ai_prompt || "");
    }, [tenantAiSettings?.appointment_booking_ai_prompt, isAppointmentPromptDirty]);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            validateAndSetFile(e.target.files[0]);
        }
    };
    const validateAndSetFile = async (file: File) => {
        const allowedTypes = ['text/plain', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        if (!allowedTypes.includes(file.type)) {
            toast.error("Invalid file type. Please upload TXT, PDF, or DOC/DOCX.");
            return;
        }
        if (file.size > 5 * 1024 * 1024) { // 5MB limit
            toast.error("File size exceeds 5MB limit.");
            return;
        }
        setIsUploading(true);
        try {
            const { extractTextFromFile } = await import('@/utils/ocr');
            const text = await extractTextFromFile(file);
            const fileData = {
                name: file.name,
                type: file.type,
                size: file.size,
                text: text,
                file: file
            }
            setSelectedFile(fileData as any);
        } catch (error) {
            console.error("Text extraction failed:", error);
            toast.error("Failed to extract text from file");
        } finally {
            setIsUploading(false);
        }
    };

    const handleInputChange = (e: any) => {
        const { name, value } = e.target;
        setInputValue((prev) => ({ ...prev, [name]: value }));

        if (name === "aiName" && value.trim().length >= 3) {
            setError((prev) => ({ ...prev, [name]: "" }));
        }
        else if (name === "aiName" && value.trim().length < 3) {
            setError((prev) => ({ ...prev, [name]: "Name must be at least 3 characters long." }));
        }

        if (name === "promptText" && value.trim().length >= 10) {
            setError((prev) => ({ ...prev, [name]: "" }));
        }
        else if (name === "promptText" && value.trim().length < 10) {
            setError((prev) => ({ ...prev, [name]: "Prompt instructions must be at least 10 characters long." }));
        }
    }

    const handleAddPrompt = () => {
        if (inputType == "text" && !inputValue?.aiName.trim() && !inputValue?.promptText.trim()) {
            setError((prev) => ({ ...prev, aiName: "Please enter a name." }));
            setError((prev) => ({ ...prev, promptText: "Prompt instructions must be at least 10 characters long." }));
            return;
        }
        if (inputType == "file" && !inputValue?.aiName.trim() && !selectedFile) {
            setError((prev) => ({ ...prev, aiName: "Please enter a name." }));
            setError((prev) => ({ ...prev, selectFile: "Please select a file." }));
            return;
        }
        if (!inputValue?.aiName.trim()) {
            setError((prev) => ({ ...prev, aiName: "Please enter a name." }));
            return;
        }
        else if (inputValue?.aiName.trim().length < 3) {
            setError((prev) => ({ ...prev, aiName: "Name must be at least 3 characters long." }));
            return;
        }

        if (inputType === 'text' && !inputValue?.promptText.trim()) {
            setError((prev) => ({ ...prev, promptText: "Please enter prompt instructions." }));
            return;
        }
        else if (inputType === 'file' && !selectedFile) {
            setError((prev) => ({ ...prev, selectFile: "Please select a file." }));
            return;
        }

        if (inputType === "text") {
            if (!inputValue?.promptText.trim()) {
                setError((prev) => ({ ...prev, promptText: "Please enter prompt instructions." }));
                return;
            }
            if (inputValue?.promptText.trim().length < 10) {
                setError((prev) => ({ ...prev, promptText: "Prompt instructions must be at least 10 characters long." }));
                return;
            }
            createPromptMutate({
                name: inputValue?.aiName.trim(),
                prompt: inputValue?.promptText.trim()
            }, {
                onSuccess: () => {
                    setInputValue({
                        aiName: "",
                        promptText: "",
                    })
                }
            });
        }
        else if (inputType === "file") {
            if (!selectedFile) {
                toast.error("Please select a file.");
                return;
            }
            createPromptMutate({
                name: inputValue?.aiName.trim(),
                prompt: selectedFile?.text
            }, {
                onSuccess: () => {
                    setInputValue({
                        aiName: "",
                        promptText: "",
                    })
                    setSelectedFile(null);
                    if (fileRef.current) fileRef.current.value = "";
                }
            });
        }
    };

    const handleToggleActive = (id: string, isActive: boolean) => {
        activatePromptMutate({ id, data: { is_active: isActive ? 0 : 1 } });
    };

    const handleSaveAppointmentBookingPrompt = () => {
        const prompt = appointmentBookingPrompt.trim();
        if (prompt && prompt.length < 10) {
            toast.error("Appointment booking prompt must be at least 10 characters long.");
            return;
        }

        updateTenantAiSettings(
            { ai_settings: { appointment_booking_ai_prompt: prompt } },
            {
                onSuccess: () => {
                    setIsAppointmentPromptDirty(false);
                    toast.success("Appointment booking AI prompt saved");
                },
                onError: (err: unknown) => {
                    const message = err instanceof Error ? err.message : "Failed to save appointment booking prompt";
                    toast.error(message);
                },
            }
        );
    };

    const promptItemsPerPage = 5;

    const activePrompts = promptsData?.data?.prompts?.filter((p: any) => p.status !== 'deleted') || [];

    const deletedPrompts = promptsDeletedData?.data?.prompts || [];
    const [deletedPromptPage, setDeletedPromptPage] = useState(1);
    const deletedPromptTotalPages = Math.ceil(deletedPrompts.length / promptItemsPerPage);
    const currentDeletedPrompts = useMemo(() => {
        const start = (deletedPromptPage - 1) * promptItemsPerPage;
        return deletedPrompts.slice(start, start + promptItemsPerPage);
    }, [deletedPrompts, deletedPromptPage]);

    const handleLocalDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        // setIsDragging(false); // Local drag state needed if separate from props. 
        // Assuming parent props `isDragging` works for the whole page or we use specific handler. 
        // For now, let's just process the file.
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            validateAndSetFile(e.dataTransfer.files[0]);
        }
    };

    const handleLocalDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
    };
    return (
        <div className="flex flex-col gap-6">
            <div className='grid grid-cols-1 lg:grid-cols-2 gap-6'>
                <GlassCard isDarkMode={isDarkMode} className="p-6">
                    <h3 className={cn("text-lg font-bold mb-2", isDarkMode ? 'text-white' : 'text-slate-900')}>
                        Add New Configuration
                    </h3>
                    <p className={cn("text-xs mb-6", isDarkMode ? 'text-white/50' : 'text-slate-500')}>
                        Configure AI persona and instructions.
                    </p>

                    <div className="space-y-4">
                        <div>
                            <label className={cn("text-xs font-semibold mb-2 block", isDarkMode ? 'text-white/70' : 'text-slate-700')}>
                                Name <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                name='aiName'
                                value={inputValue?.aiName}
                                onChange={handleInputChange}
                                placeholder="e.g. Receptionist Bot"
                                className={cn(
                                    "w-full px-4 py-2.5 rounded-lg text-sm border transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/30",
                                    isDarkMode ? 'bg-white/5 border-white/10 text-white placeholder:text-white/30' : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400',
                                    error?.aiName ? 'border-red-500' : ''
                                )}
                            />
                            {error?.aiName && (
                                <p className="text-xs text-red-500 mt-2">{error.aiName}</p>
                            )}
                        </div>

                        <div>
                            <label className={cn("text-xs font-semibold mb-2 block", isDarkMode ? 'text-white/70' : 'text-slate-700')}>
                                Prompt Source
                            </label>
                            <div className="flex space-x-2">
                                <button
                                    onClick={() => setInputType('text')}
                                    className={cn(
                                        "flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all",
                                        inputType === 'text'
                                            ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20'
                                            : isDarkMode ? 'border border-white/10 text-white/70 hover:bg-white/10' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                                    )}
                                >
                                    <FileText className="inline-block mr-2" size={16} />
                                    Text Input
                                </button>
                                <button
                                    onClick={() => setInputType('file')}
                                    className={cn(
                                        "flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all",
                                        inputType === 'file'
                                            ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20'
                                            : isDarkMode ? 'border border-white/10 text-white/70 hover:bg-white/10' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                                    )}
                                >
                                    <Upload className="inline-block mr-2" size={16} />
                                    Upload File
                                </button>
                            </div>
                        </div>

                        {inputType === 'text' ? (
                            <div className="animate-in fade-in duration-300">
                                <label className={cn("text-xs font-semibold mb-2 block", isDarkMode ? 'text-white/70' : 'text-slate-700')}>
                                    Prompt Instructions <span className="text-red-500">*</span>
                                </label>
                                <textarea
                                    name='promptText'
                                    onChange={handleInputChange}
                                    value={inputValue?.promptText}
                                    placeholder="Enter detailed instructions for the AI..."
                                    rows={8}
                                    className={cn(
                                        "w-full px-4 py-3 rounded-lg text-sm border transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/30 resize-none",
                                        isDarkMode ? 'bg-white/5 border-white/10 text-white placeholder:text-white/30' : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400',
                                        error?.promptText ? 'border-red-500' : ''
                                    )}
                                />
                                <div className='flex justify-between items-center'>
                                    <p className="text-xs text-red-500 mt-1">{error?.promptText}</p>

                                    <p className={cn("text-xs mt-2 text-right", isDarkMode ? 'text-white/40' : 'text-slate-400')}>
                                        {inputValue?.promptText?.length} characters
                                    </p>
                                </div>

                            </div>
                        ) : (
                            <div className="animate-in fade-in duration-300">
                                <label className={cn("text-xs font-semibold mb-2 block", isDarkMode ? 'text-white/70' : 'text-slate-700')}>
                                    Upload Prompt File <span className="text-red-500">*</span>
                                </label>

                                {!selectedFile ? (
                                    <>
                                        <input
                                            ref={fileRef}
                                            type="file"
                                            accept=".pdf,.doc,.docx,.txt"
                                            onChange={handleFileSelect}
                                            className="hidden"
                                        />
                                        <div
                                            onClick={() => fileRef.current?.click()}
                                            onDragOver={handleLocalDragOver}
                                            onDrop={handleLocalDrop}
                                            className={cn(
                                                "border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center space-y-3 transition-all cursor-pointer group hover:border-emerald-500/50",
                                                isDarkMode ? 'border-white/10 bg-white/5 hover:bg-white/10' : 'border-slate-200 bg-slate-50 hover:bg-slate-100',
                                                isUploading && 'opacity-50 pointer-events-none'
                                            )}
                                        >
                                            <div className={cn(
                                                "w-12 h-12 rounded-full flex items-center justify-center transition-all group-hover:scale-110",
                                                isDarkMode ? 'bg-emerald-500/10' : 'bg-emerald-50'
                                            )}>
                                                {isUploading ? (
                                                    <Loader2 className="text-emerald-500 animate-spin" size={24} />
                                                ) : (
                                                    <FileUp className="text-emerald-500" size={24} />
                                                )}
                                            </div>
                                            <div className="text-center">
                                                <p className={cn("text-sm font-medium", isDarkMode ? 'text-white' : 'text-slate-900')}>
                                                    Click to upload or drag & drop
                                                </p>
                                                <p className={cn("text-xs mt-1", isDarkMode ? 'text-white/40' : 'text-slate-400')}>
                                                    TXT, PDF, DOC (Max 5MB)
                                                </p>
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className={cn(
                                        "relative p-4 rounded-xl border flex items-center justify-between group",
                                        isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200'
                                    )}>
                                        <div className="flex items-center space-x-3 overflow-hidden">
                                            <div className={cn(
                                                "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                                                isDarkMode ? 'bg-blue-500/10' : 'bg-blue-50'
                                            )}>
                                                <FileText className="text-blue-500" size={20} />
                                            </div>
                                            <div className="min-w-0">
                                                <p className={cn("text-sm font-medium truncate", isDarkMode ? 'text-white' : 'text-slate-900')}>
                                                    {selectedFile.name}
                                                </p>
                                                <p className={cn("text-xs", isDarkMode ? 'text-white/40' : 'text-slate-500')}>
                                                    {(selectedFile.size / 1024).toFixed(1)} KB
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => {
                                                setSelectedFile(null);
                                                if (fileRef.current) fileRef.current.value = "";
                                            }}
                                            className={cn(
                                                "text-sm font-medium transition-colors",
                                                isDarkMode ? 'text-red-400 hover:text-red-300' : 'text-red-500 hover:text-red-600'
                                            )}
                                        >
                                            Remove
                                        </button>
                                    </div>
                                )}
                                {error.selectFile && <p className="text-red-500 text-sm mt-1">{error.selectFile}</p>}
                            </div>
                        )}

                        <button
                            onClick={handleAddPrompt}
                            disabled={isCreatePromptPending || isUploading}
                            className="w-full px-6 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center space-x-2"
                        >
                            {(isCreatePromptPending) && <Loader2 className="animate-spin" size={16} />}
                            <span>Save Configuration</span>
                        </button>
                    </div>
                </GlassCard>

                <GlassCard isDarkMode={isDarkMode} className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className={cn("text-lg font-bold", isDarkMode ? 'text-white' : 'text-slate-900')}>
                                Configured Prompts
                            </h3>
                            <p className={cn("text-xs mt-1", isDarkMode ? 'text-white/50' : 'text-slate-500')}>
                                Manage AI personalities and system prompts.
                            </p>
                        </div>
                    </div>

                    {promptReviewRequired && (
                        <div className={cn("mb-4 p-4 rounded-xl border text-xs", isDarkMode ? "bg-amber-500/10 border-amber-500/30 text-amber-200" : "bg-amber-50 border-amber-200 text-amber-800")}>
                            <p className="font-semibold mb-1">Prompt review required</p>
                            <p className="mb-3">Your business industry was changed. Your saved prompts are preserved, but instructions that do not apply to the new industry (for example medical appointment steps) are withheld from the AI until you review them.</p>
                            <button
                                onClick={() => acknowledgePromptReview()}
                                disabled={isAcknowledgingReview}
                                className="px-4 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
                            >
                                {isAcknowledgingReview ? "Confirming..." : "I have reviewed my prompts"}
                            </button>
                        </div>
                    )}

                    <div className="space-y-3 max-h-[420px] overflow-y-auto no-scrollbar pr-1">
                        {isPromptsLoading ? (
                            Array.from({ length: 3 }).map((_, index) => (
                                <div
                                    key={index}
                                    className={cn(
                                        "p-4 rounded-xl border animate-pulse",
                                        isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'
                                    )}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-start space-x-4 flex-1">
                                            <div className={cn(
                                                "w-10 h-10 rounded-lg shrink-0",
                                                isDarkMode ? 'bg-white/10' : 'bg-slate-200'
                                            )} />
                                            <div className="flex-1 min-w-0 space-y-2">
                                                <div className={cn("h-4 w-32 rounded", isDarkMode ? 'bg-white/10' : 'bg-slate-200')} />
                                                <div className={cn("h-3 w-24 rounded", isDarkMode ? 'bg-white/10' : 'bg-slate-200')} />
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-4">
                                            <div className={cn("w-11 h-6 rounded-full", isDarkMode ? 'bg-white/10' : 'bg-slate-200')} />
                                            <div className={cn("w-8 h-8 rounded-lg", isDarkMode ? 'bg-white/10' : 'bg-slate-200')} />
                                        </div>
                                    </div>
                                </div>
                            ))
                        ) : activePrompts.length > 0 ? (
                            activePrompts.map((prompt: any) => (
                                <div
                                    key={prompt.id}
                                    className={cn(
                                        "p-4 rounded-xl border transition-all hover:border-emerald-500/30 group",
                                        isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'
                                    )}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center space-x-4 flex-1">
                                            <div className={cn(
                                                "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                                                isDarkMode ? 'bg-blue-500/10' : 'bg-blue-50'
                                            )}>
                                                <FileText className="text-blue-500" size={20} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h4 className={cn("text-sm font-semibold mb-0.5", isDarkMode ? 'text-white' : 'text-slate-900')}>
                                                    {prompt.name}
                                                </h4>
                                                <p className={cn("text-xs", isDarkMode ? 'text-white/40' : 'text-slate-500')}>
                                                    {formatDate(prompt.created_at)}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <label className="relative inline-flex items-center cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    className="sr-only peer"
                                                    disabled={promptsData?.data?.prompts?.every((prompt: any) => prompt?.is_active == 0) ? false : prompt.is_active == 1 ? false : true}
                                                    checked={prompt.is_active == 1 ? true : false}
                                                    onChange={() => handleToggleActive(prompt.id, prompt.is_active)}
                                                />
                                                <div className={cn(
                                                    "w-11 h-6 rounded-full peer transition-all",
                                                    "peer-checked:bg-emerald-600",
                                                    "peer-disabled:opacity-40 peer-disabled:cursor-not-allowed",
                                                    isDarkMode ? 'bg-white/10' : 'bg-slate-300'
                                                )}>
                                                    <div className={cn(
                                                        "absolute top-0.5 left-0.5 bg-white rounded-full h-5 w-5 transition-all",
                                                        "peer-checked:translate-x-5",
                                                        prompt.is_active == 1 ? "translate-x-5" : "translate-x-0"
                                                    )} />
                                                </div>
                                            </label>
                                            <ActionMenu
                                                isDarkMode={isDarkMode}
                                                isView={true}
                                                isEdit={true}
                                                isDelete={true}
                                                onView={() => handleView(prompt, 'prompt')}
                                                onEdit={() => handleEdit(prompt, 'prompt')}
                                                onDelete={() => handleDeleteClick(prompt, 'prompt')}
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="flex flex-col items-center justify-center h-[200px] text-center">
                                <FileText className={cn("mb-3", isDarkMode ? 'text-white/20' : 'text-slate-300')} size={40} />
                                <p className={cn("text-sm", isDarkMode ? 'text-white/40' : 'text-slate-400')}>
                                    No prompts configured
                                </p>
                                <p className={cn("text-xs mt-1", isDarkMode ? 'text-white/30' : 'text-slate-400')}>
                                    Create a new configuration to get started
                                </p>
                            </div>
                        )}
                    </div>
                </GlassCard>
            </div>

            {showAppointmentBookingPrompt && (
                <GlassCard isDarkMode={isDarkMode} className="p-6">
                    <div className="flex items-start justify-between gap-4 mb-5">
                        <div>
                            <h3 className={cn("text-lg font-bold", isDarkMode ? 'text-white' : 'text-slate-900')}>
                                Appointment Booking AI Agent Prompt
                            </h3>
                            <p className={cn("text-xs mt-1", isDarkMode ? 'text-white/50' : 'text-slate-500')}>
                                Customize what information the AI appointment intake assistant collects. If left blank, it collects Name, Email, and Reason for Visit. This flow does not create or confirm appointments.
                            </p>
                        </div>
                        {isAppointmentPromptSaving && (
                            <Loader2 className="text-emerald-500 animate-spin shrink-0" size={18} />
                        )}
                    </div>

                    <div className="space-y-3">
                        <textarea
                            value={appointmentBookingPrompt}
                            onChange={(e) => {
                                setAppointmentBookingPrompt(e.target.value);
                                setIsAppointmentPromptDirty(true);
                            }}
                            placeholder="Example: Collect Name, Email, Age, and Reason for Visit. Ask all fields together, then tell the patient our team will contact them."
                            rows={7}
                            className={cn(
                                "w-full px-4 py-3 rounded-lg text-sm border transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/30 resize-none",
                                isDarkMode ? 'bg-white/5 border-white/10 text-white placeholder:text-white/30' : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                            )}
                        />
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className={cn("text-xs", isDarkMode ? 'text-white/40' : 'text-slate-400')}>
                                {appointmentBookingPrompt.length} characters
                            </p>
                            <button
                                type="button"
                                onClick={handleSaveAppointmentBookingPrompt}
                                disabled={isAppointmentPromptSaving}
                                className="px-6 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center space-x-2"
                            >
                                {isAppointmentPromptSaving && <Loader2 className="animate-spin" size={16} />}
                                <span>{isAppointmentPromptSaving ? "Saving..." : "Save Appointment Prompt"}</span>
                            </button>
                        </div>
                    </div>
                </GlassCard>
            )}

            <GlassCard isDarkMode={isDarkMode} className="p-6">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h3 className={cn("text-lg font-bold", isDarkMode ? 'text-white' : 'text-slate-900')}>
                            Deleted Prompts
                        </h3>
                        <p className={cn("text-xs mt-1", isDarkMode ? 'text-white/50' : 'text-slate-500')}>
                            Prompts that have been deleted.
                        </p>
                    </div>
                </div>

                <div className="space-y-3">
                    {isPromptsLoading ? (
                        Array.from({ length: 3 }).map((_, index) => (
                            <div
                                key={index}
                                className={cn(
                                    "p-4 rounded-xl border animate-pulse",
                                    isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'
                                )}
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-start space-x-4 flex-1">
                                        <div className={cn(
                                            "w-10 h-10 rounded-lg shrink-0",
                                            isDarkMode ? 'bg-white/10' : 'bg-slate-200'
                                        )} />
                                        <div className="flex-1 min-w-0 space-y-2">
                                            <div className="flex items-center space-x-3">
                                                <div className={cn("h-4 w-32 rounded", isDarkMode ? 'bg-white/10' : 'bg-slate-200')} />
                                                <div className={cn("h-3 w-24 rounded", isDarkMode ? 'bg-white/10' : 'bg-slate-200')} />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center space-x-4">
                                        <div className={cn("w-11 h-6 rounded-full", isDarkMode ? 'bg-white/10' : 'bg-slate-200')} />
                                        <div className={cn("w-8 h-8 rounded-lg", isDarkMode ? 'bg-white/10' : 'bg-slate-200')} />
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : deletedPrompts.length > 0 ? (
                        currentDeletedPrompts.map((prompt: any) => (
                            <div
                                key={prompt.id}
                                className={cn(
                                    "p-4 rounded-xl border transition-all hover:border-emerald-500/30 group",
                                    isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'
                                )}
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center space-x-4 flex-1">
                                        <div className={cn(
                                            "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                                            isDarkMode ? 'bg-blue-500/10' : 'bg-blue-50'
                                        )}>
                                            <FileText className="text-blue-500" size={20} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h4 className={cn("text-sm font-semibold mb-0.5", isDarkMode ? 'text-white' : 'text-slate-900')}>
                                                {prompt.name}
                                            </h4>
                                            <p className={cn("text-xs", isDarkMode ? 'text-white/40' : 'text-slate-500')}>
                                                {formatDate(prompt.created_at)}
                                            </p>
                                        </div>
                                    </div>
                                    {user?.role == "tenant_admin" && <ActionMenu
                                        isDarkMode={isDarkMode}
                                        isPermanentDelete={true}
                                        isRestore={true}
                                        onPermanentDelete={() => handlePermanentDeleteClick(prompt, "prompt", true)}
                                        onRestore={() => handleRestore(prompt, "prompt")}
                                    />}
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="flex flex-col items-center justify-center h-[200px] text-center">
                            <Trash2 className={cn("mb-3", isDarkMode ? 'text-white/20' : 'text-slate-300')} size={40} />
                            <p className={cn("text-sm", isDarkMode ? 'text-white/40' : 'text-slate-400')}>
                                No deleted prompts found
                            </p>
                            <p className={cn("text-xs mt-1", isDarkMode ? 'text-white/30' : 'text-slate-400')}>
                                Deleted prompts will appear here
                            </p>
                        </div>
                    )}
                </div>
                {deletedPrompts.length > 0 && (
                    <div className="mt-4">
                        <Pagination
                            currentPage={deletedPromptPage}
                            totalPages={Math.max(1, deletedPromptTotalPages)}
                            onPageChange={setDeletedPromptPage}
                            totalItems={deletedPrompts.length}
                            itemsPerPage={promptItemsPerPage}
                            isDarkMode={isDarkMode}
                        />
                    </div>
                )}
            </GlassCard>
        </div>
    );
};
