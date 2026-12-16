import { _axios } from "@/helper/axios";
import type { ChatLocation } from "@/components/views/chats/locationUtils";

export interface SendMessageData {
  phone: string;
  message?: string;
  contact_id?: string;
  name?: string;
  phone_number_id?: string;
}

export interface SendLocationMessageData extends SendMessageData {
  message_type: "location";
  location: ChatLocation;
}

export class MessagesApiData {
  getMessagesByPhone = async (phone: string) => {
    return await _axios("get", `/whatsapp/chats/${phone}`);
  };

  getAllChats = async () => {
    return await _axios("get", "/whatsapp/chats");
  };

  getAllLiveChats = async () => {
    return await _axios("get", "/whatsapp/live-chats")

  };

  getAllHistoryChats = async () => {
    return await _axios("get", "/whatsapp/history-chats")

  };

  addMessage = async (data: SendMessageData | SendLocationMessageData | FormData) => {
    // _axios auto-detects FormData and omits Content-Type so the browser sets the boundary
    return await _axios("post", "/whatsapp/chats/send", data);
  };

  updateSeen = async (phone: string) => {
    return await _axios(
      "put",
      `/whatsapp/chats/mark?phone=${phone}`
    );
  };

  chatSuggest = async (data: any) => {
    return await _axios("post", "/whatsapp/chats/suggest", data)
  }

  sendTemplateMessage = async (data: { phone: string; contact_id: string; template_id: string; components?: any[] }) => {
    return await _axios("post", "/whatsapp/chats/send-template", data);
  };

  claimChat = async (contact_id: string) => {
    return await _axios("post", "/whatsapp/live-chat/claim", { contact_id });
  };

  assignAgent = async (contact_id: string, agent_id: string) => {
    return await _axios("put", "/whatsapp/live-chat/assign", { contact_id, agent_id });
  };

  getAgents = async () => {
    return await _axios("get", "/whatsapp/live-chats/agents");
  };

  toggleSilenceAi = async (contact_id: string, is_ai_silenced: boolean) => {
    return await _axios("patch", `/whatsapp/contact/${contact_id}/silence`, { is_ai_silenced });
  };
}
