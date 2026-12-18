import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/contexts/AppContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { initHkdChatWidget } from '@/lib/hkdChatWidget';

// Kundeservice-chatten. Samme design som chatten på hiskingdomministry.no og
// tk-design.no; selve chatten ligger i src/lib/hkdChatWidget.js.

const getMemberEmail = (m) => {
  if (m?.loginEmail) return m.loginEmail;
  const cdEmails = m?.contactDetails?.emails || [];
  if (cdEmails[0]) {
    return typeof cdEmails[0] === 'object' ? cdEmails[0].email : cdEmails[0];
  }
  return m?.contact?.email || m?.contactDetails?.email || '';
};

const getMemberName = (m) => {
  const first = m?.contactDetails?.firstName || m?.contact?.firstName;
  const last = m?.contactDetails?.lastName || m?.contact?.lastName || '';
  if (first) return `${first} ${last}`.trim();
  return m?.profile?.nickname || '';
};

const toChatMember = (isLoggedIn, member) => {
  if (!isLoggedIn || !member) return null;
  const email = getMemberEmail(member);
  if (!email) return null;
  return {
    email,
    name: getMemberName(member),
    memberId: member._id || null,
    contactId: member.contactId || member.contact?._id || null
  };
};

export default function HkmChatWidget() {
  const { language } = useLanguage();
  const { isLoggedIn, member } = useApp();
  const navigate = useNavigate();
  const chatRef = useRef(null);
  const memberRef = useRef(null);
  const navigateRef = useRef(navigate);

  memberRef.current = toChatMember(isLoggedIn, member);
  navigateRef.current = navigate;

  // Bygg chatten på nytt når språket endres.
  useEffect(() => {
    const chat = initHkdChatWidget({
      language,
      member: memberRef.current,
      onNavigate: (href) => navigateRef.current(href)
    });
    chatRef.current = chat;
    return () => {
      chat?.destroy();
      chatRef.current = null;
    };
  }, [language]);

  const memberKey = memberRef.current ? `${memberRef.current.email}|${memberRef.current.memberId || ''}` : '';
  useEffect(() => {
    chatRef.current?.setMember(memberRef.current);
  }, [memberKey]);

  return null;
}
