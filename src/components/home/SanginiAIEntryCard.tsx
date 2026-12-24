"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mic, MicOff, Send, MessageCircle } from "lucide-react";
import { useSangini } from "@/lib/store";
import { parseMultilingualInput } from "@/lib/i18n";
import {
  isSpeechRecognitionSupported,
  startVoiceRecognition,
} from "@/lib/speech";

const EXAMPLE_PROMPTS = [
  "આજનો ઘરનો ખર્ચ લખો.",
  "આજે શું બનાવું?",
  "મને ઘર ગોઠવવામાં મદદ કરો.",
];

export function SanginiAIEntryCard() {
  const router = useRouter();
  const { state, addExpense, addChatMessage } = useSangini();
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const sendToSangini = (
    raw: string,
    source: "voice" | "manual" | "chip"
  ) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    setText("");

    // Reuse existing Sangini chat store & multilingual parser
    addChatMessage({ sender: "user", kind: "text", text: cleaned });

    const parsed = parseMultilingualInput(cleaned, state.profile.language);
    if (parsed.kind === "vendor_pick" && parsed.amount) {
      addChatMessage({
        sender: "sangini",
        kind: "vendor_pick",
        text: parsed.replyText,
        pendingExpense: {
          title: parsed.title,
          amount: parsed.amount,
          source,
        },
      });
    } else if (parsed.kind === "expense" && parsed.amount && parsed.category) {
      const exp = addExpense({
        title: parsed.title,
        amount: parsed.amount,
        category: parsed.category,
        source,
      });
      addChatMessage({
        sender: "sangini",
        kind: "receipt",
        text: parsed.replyText,
        expenseId: exp.id,
      });
    } else if (parsed.kind === "voice_helper") {
      addChatMessage({
        sender: "sangini",
        kind: "voice_helper",
        text: parsed.replyText,
      });
    } else {
      addChatMessage({
        sender: "sangini",
        kind: "text",
        text: parsed.replyText,
      });
    }

    router.push("/chat");
  };

  const handleMicToggle = () => {
    if (listening) {
      stopRef.current?.();
      setListening(false);
      setVoiceNote(null);
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      setVoiceNote("આ બ્રાઉઝરમાં માઈક ઉપલબ્ધ નથી — નીચે લખો અથવા ચેટ ખોલો.");
      setTimeout(() => setVoiceNote(null), 3500);
      return;
    }

    setListening(true);
    setVoiceNote("સાંભળી રહી છું — હવે બોલો...");
    stopRef.current = startVoiceRecognition({
      lang: state.profile.language,
      onResult: (transcript) => {
        setListening(false);
        setVoiceNote(null);
        if (transcript && transcript.trim().length > 0) {
          sendToSangini(transcript, "voice");
        }
      },
      onError: () => {
        setListening(false);
        setVoiceNote("માઈક શરૂ ન થયું — કૃપા કરીને લખીને પૂછો.");
        setTimeout(() => setVoiceNote(null), 3500);
      },
      onEnd: () => {
        setListening(false);
      },
    });
  };

  return (
    <section
      aria-label="સંગિની AI સહાયક"
      className="rounded-[20px] border border-[#075E54]/15 bg-white p-4 shadow-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-heading text-xl leading-snug text-[#075E54]">
            સંગિની અહીં છે!
          </h2>
          <p className="mt-0.5 text-sm leading-relaxed text-on-surface-variant">
            કહો, આજે હું તમારી શું મદદ કરું?
          </p>
        </div>
        <Link
          href="/chat"
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-[#D9FDD3] px-3 text-xs font-semibold text-[#075E54] transition active:scale-95"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>ચેટ</span>
        </Link>
      </div>

      {/* Large Microphone Action */}
      <div className="mt-3.5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleMicToggle}
          aria-label={listening ? "માઈક બંધ કરો" : "બોલીને સંગિની સાથે વાત કરો"}
          className={`flex min-h-[56px] flex-1 items-center justify-center gap-2.5 rounded-2xl px-4 text-sm font-semibold shadow-sm transition active:scale-[0.98] ${
            listening
              ? "animate-pulse bg-[#BA1A1A] text-white"
              : "bg-[#25D366] text-[#161D1B]"
          }`}
        >
          {listening ? (
            <>
              <MicOff className="h-5 w-5" />
              <span>સાંભળી રહી છું... (બંધ કરો)</span>
            </>
          ) : (
            <>
              <Mic className="h-5 w-5" strokeWidth={2.4} />
              <span>બોલીને પૂછો (Tap to Speak)</span>
            </>
          )}
        </button>
      </div>

      {voiceNote && (
        <p className="mt-2 rounded-xl bg-[#D9FDD3]/70 px-3 py-1.5 text-xs font-medium text-[#075E54]">
          {voiceNote}
        </p>
      )}

      {/* Text Input Entry */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendToSangini(text, "manual");
        }}
        className="mt-3 flex min-h-[48px] items-center gap-2 rounded-full border border-outline-variant bg-[#EFEAE2]/65 px-3.5"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="અથવા અહીં લખો..."
          aria-label="સંગિનીને સંદેશ લખો"
          className="min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant"
        />
        <button
          type="submit"
          aria-label="સંદેશ મોકલો"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#075E54] text-white transition active:scale-95"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {/* Contextual Example Prompts */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {EXAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => sendToSangini(prompt, "chip")}
            className="min-h-[38px] rounded-full border border-[#075E54]/20 bg-[#D9FDD3]/45 px-3 text-left text-xs font-medium text-[#075E54] transition active:scale-95"
          >
            {prompt}
          </button>
        ))}
      </div>
    </section>
  );
}
