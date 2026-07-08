// Category and priority scheme for IT support ticket triage.
// This is the single source of truth the agent's system prompt is built from,
// so the model and the rest of the code never drift apart.

export const CATEGORIES = {
  access_account: {
    label: "Access & Account",
    description:
      "Login failures, password/MFA resets, account lockouts, permission or access-grant requests.",
  },
  hardware: {
    label: "Hardware",
    description:
      "Laptops, monitors, printers, peripherals, or other physical equipment that is broken, missing, or needs replacement.",
  },
  software_application: {
    label: "Software & Applications",
    description:
      "App crashes, bugs, installation/update requests, licensing issues for non-security software.",
  },
  network_connectivity: {
    label: "Network & Connectivity",
    description:
      "VPN, Wi-Fi, DNS, intranet, or internet connectivity problems, including partial or full outages.",
  },
  security_incident: {
    label: "Security Incident",
    description:
      "Suspected phishing, malware, unauthorized access, data leaks, or any active/possible security breach.",
  },
  general_inquiry: {
    label: "General Inquiry",
    description:
      "How-to questions, feature requests, or anything non-urgent that doesn't fit the other categories.",
  },
};

export const PRIORITIES = {
  P0: {
    label: "Critical",
    description:
      "Active security incidents, outages affecting many users, or a complete stoppage of a business-critical function. Needs attention within minutes.",
  },
  P1: {
    label: "High",
    description:
      "A single user is fully blocked from doing their job (can't log in, dead hardware with no workaround, VPN down for a remote-only worker). Needs attention within hours.",
  },
  P2: {
    label: "Normal",
    description:
      "Everything else: minor bugs, non-blocking issues, general questions, feature requests. Handled in the normal queue.",
  },
};

export const TOOL_NAMES = [
  "lookup_knowledge_base",
  "search_similar_tickets",
  "draft_acknowledgment",
  "escalate_to_human",
];
