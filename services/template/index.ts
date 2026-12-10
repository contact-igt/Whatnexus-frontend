import { _axios } from "@/helper/axios"

export class templateApiData {
    createTemplate = async (data: any) => {
        return await _axios("post", "/whatsapp/whatsapp-template", data)
    }
    updateTemplate = async (templateId: string, data: any) => {
        return await _axios("put", `/whatsapp/whatsapp-template/${templateId}`, data)
    }
    getAllTemplate = async () => {
        return await _axios("get", "/whatsapp/whatsapp-templates")
    }
    submitTemplate = async (template_id: any, allowCategoryMismatch = false) => {
        return await _axios("post", `/whatsapp/whatsapp-template/${template_id}/submit`, { allow_category_mismatch: allowCategoryMismatch })
    }
    resubmitTemplate = async (template_id: any, allowCategoryMismatch = false) => {
        return await _axios("post", `/whatsapp/whatsapp-template/${template_id}/resubmit`, { allow_category_mismatch: allowCategoryMismatch })
    }
    syncTemplateById = async (template_id: any) => {
        return await _axios("get", `/whatsapp/whatsapp-template/${template_id}/sync`)
    }
    syncAllTemplate = async () => {
        return await _axios("post", `/whatsapp/whatsapp-templates/sync`)
    }
    softDeleteTemplate = async (template_id: any) => {
        return await _axios("delete", `/whatsapp/whatsapp-template/${template_id}/soft`)
    }
    permanentDeleteTemplate = async (template_id: any) => {
        return await _axios("delete", `/whatsapp/whatsapp-template/${template_id}/permanent`)
    }
    restoreTemplate = async (template_id: any) => {
        return await _axios("post", `/whatsapp/whatsapp-template/${template_id}/restore`)
    }
    getTemplateById = async (template_id: any) => {
        return await _axios("get", `/whatsapp/whatsapp-template/${template_id}`)
    }
    generateAiTemplate = async (data: any) => {
        return await _axios("post", "/whatsapp/whatsapp-template/generate-ai", data)
    }
    getDeletedTemplates = async () => {
        return await _axios("get", "/whatsapp/whatsapp-templates/deleted/list")
    }
    uploadMedia = async (
        file: File,
        type: 'image' | 'video' | 'document'
    ): Promise<{
        url: string;
        media_handle?: string;
        media_asset_id?: string;
        media_id?: string;
        media_status?: 'READY';
        file_name?: string;
        upload_time?: string;
    }> => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('type', type === 'document' ? 'raw' : type);
        return await _axios("post", "/whatsapp/whatsapp-template/upload-media", formData);
    }
}
