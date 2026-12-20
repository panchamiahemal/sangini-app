"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  Check,
  Clock,
  Eye,
  EyeOff,
  Heart,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { openWhatsApp } from "@/lib/whatsapp";
import { STITCH_MEDIA } from "@/lib/media";
import { BottomNav } from "@/components/BottomNav";
import type { HunarPrivacy, HunarTab } from "@/types/sangini";

const TABS: { id: HunarTab; label: string; sub: string }[] = [
  { id: "kala", label: "Meri Kala", sub: "Hobby Showcase" },
  { id: "gyan", label: "Gyan & Seva", sub: "Tips & Teaching" },
  { id: "kamai", label: "Kamai", sub: "Sell from Home" },
];

function formatTimeLeft(expiresAtIso: string, nowMs: number): string {
  const diff = new Date(expiresAtIso).getTime() - nowMs;
  if (diff <= 0) return "Expired";
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}h ${mins}m left`;
}

/** Compress uploaded photo to lightweight base64 JPEG for localStorage */
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 540;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function MeraHunarPage() {
  const {
    state,
    addHunarPost,
    repostHunar,
    likeHunar,
    addHunarOrder,
    toggleHunarOrderPaid,
    deleteHunarOrder,
  } = useSangini();
  const [activeTab, setActiveTab] = useState<HunarTab>("kala");
  const [showCreate, setShowCreate] = useState(false);
  const [showAddOrder, setShowAddOrder] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [orderQty, setOrderQty] = useState("1");
  const [orderAmt, setOrderAmt] = useState("180");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toast, setToast] = useState<string | null>(null);

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerName.trim() || !orderAmt) return;
    addHunarOrder({
      storyTitle: state.hunarPosts.find((p) => p.tab === "kamai")?.title || "Handmade Item",
      buyerName: buyerName.trim(),
      buyerPhone: buyerPhone.replace(/[^\d]/g, "") || "919898633773",
      quantity: Math.max(1, Number(orderQty) || 1),
      totalAmount: Math.max(1, Number(orderAmt) || 180),
      paymentStatus: "unpaid",
      deliveryDate: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10),
      upiId: "meera.khakhra@upi",
    });
    setBuyerName("");
    setBuyerPhone("");
    setOrderQty("1");
    setOrderAmt("180");
    setShowAddOrder(false);
    setToast("Order added to your Kamai tracker!");
    setTimeout(() => setToast(null), 2500);
  };

  // Create form state
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("");
  const [upiId, setUpiId] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [mediaType, setMediaType] = useState<"image" | "video">("image");
  const [privacy, setPrivacy] = useState<HunarPrivacy>({
    showName: true,
    showCity: true,
    showContact: true,
    allowComments: true,
  });

  const togglePrivacy = (key: keyof HunarPrivacy) => {
    setPrivacy((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const filteredPosts = state.hunarPosts.filter((p) => p.tab === activeTab);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith("video/")) {
      const objectUrl = URL.createObjectURL(file);
      setMediaType("video");
      setPhotoUrl(objectUrl);
      return;
    }
    try {
      const compressed = await compressImage(file);
      setMediaType("image");
      setPhotoUrl(compressed);
    } catch {
      // ignore invalid image
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const fallbackSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">
        <rect width="600" height="800" fill="${activeTab === "kamai" ? "#904D00" : activeTab === "gyan" ? "#00453D" : "#8A3C00"}"/>
        <text x="300" y="340" font-size="120" text-anchor="middle">${activeTab === "kamai" ? "🛍️" : activeTab === "gyan" ? "💡" : "🎨"}</text>
        <text x="300" y="480" font-family="sans-serif" font-size="36" font-weight="700" fill="#fff" text-anchor="middle">${title.trim().slice(0, 22)}</text>
        <text x="300" y="535" font-family="sans-serif" font-size="22" fill="rgba(255,255,255,0.85)" text-anchor="middle">By ${state.profile.name}</text>
      </svg>`
    )}`;

    addHunarPost({
      tab: activeTab,
      title: title.trim(),
      description: desc.trim() || "Shared proudly on Sangini Mera Hunar.",
      authorName: state.profile.name,
      city: state.profile.city,
      price: activeTab === "kamai" && price ? Number(price) : undefined,
      upiId: activeTab === "kamai" && upiId.trim() ? upiId.trim() : undefined,
      imageDataUrl: photoUrl || fallbackSvg,
      mediaType: photoUrl ? mediaType : "image",
      privacy,
      whatsappPhone: "919898633773",
    });

    setTitle("");
    setDesc("");
    setPrice("");
    setUpiId("");
    setPhotoUrl("");
    setMediaType("image");
    setPrivacy({
      showName: true,
      showCity: true,
      showContact: true,
      allowComments: true,
    });
    setShowCreate(false);
    setToast("Posted to My Hunar Album! +15 Coins • Live for 24 hours.");
    setTimeout(() => setToast(null), 3200);
  };

  const handleRepost = (id: string) => {
    repostHunar(id);
    setToast("Story reposted! Fresh 24-hour countdown started.");
    setTimeout(() => setToast(null), 2600);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between bg-tertiary px-4 py-3 text-white shadow-md">
        <div className="flex items-center gap-2.5">
          <Link
            href="/chat"
            aria-label="Back to Chat"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="font-heading text-lg leading-tight">Mera Hunar</h1>
            <p className="text-[11px] text-on-tertiary-container">
              24-Hour Stories &amp; Local Album
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-secondary-container px-3 text-xs font-semibold text-on-secondary-container transition active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Post
        </button>
      </header>

      {/* 3 Inclusive Tabs */}
      <div className="grid grid-cols-3 gap-1.5 border-b border-outline-variant/40 bg-surface-container-lowest p-2">
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl px-2 py-2 text-center transition active:scale-95 ${
                active ? "bg-tertiary text-white shadow-sm" : "bg-surface-container-low text-on-surface"
              }`}
            >
              <div className="text-xs font-bold">{t.label}</div>
              <div className={`text-[10px] ${active ? "text-on-tertiary-container" : "text-on-surface-variant"}`}>
                {t.sub}
              </div>
            </button>
          );
        })}
      </div>

      <main className="flex-1 space-y-4 p-4 pb-28">
        {toast && (
          <div className="rounded-xl bg-primary px-3.5 py-2.5 text-center text-xs font-semibold text-white shadow-md">
            {toast}
          </div>
        )}

        {/* Create Post Form */}
        {showCreate && (
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-2xl border border-tertiary/25 bg-surface-container-lowest p-4 shadow-card"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base text-on-surface">
                New {TABS.find((t) => t.id === activeTab)?.label} Story
              </h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-on-surface-variant" />
              </button>
            </div>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-tertiary/40 bg-[#FCECE4]/50 px-3 py-3 text-xs font-semibold text-tertiary">
              <Camera className="h-4 w-4" />
              {photoUrl
                ? `${mediaType === "video" ? "Video" : "Photo"} Selected (Tap to change)`
                : "Add Photo or Short Video"}
              <input
                type="file"
                accept="image/*,video/*"
                onChange={handlePhotoPick}
                className="hidden"
              />
            </label>

            {photoUrl && (
              <div className="relative flex max-h-60 w-full items-center justify-center overflow-hidden rounded-xl bg-black/90">
                {mediaType === "video" ? (
                  <video
                    src={photoUrl}
                    controls
                    playsInline
                    className="max-h-60 w-full object-contain"
                  />
                ) : (
                  <img
                    src={photoUrl}
                    alt="Selected preview"
                    className="max-h-60 w-full object-contain"
                  />
                )}
              </div>
            )}

            <input
              type="text"
              required
              placeholder="Title (e.g., Handmade Papad / Rangoli)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="touch-target w-full rounded-xl border border-outline-variant px-3.5 text-sm outline-none focus:border-tertiary"
            />
            <textarea
              rows={2}
              placeholder="Short note or story..."
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className="w-full rounded-xl border border-outline-variant px-3.5 py-2.5 text-sm outline-none focus:border-tertiary"
            />

            {activeTab === "kamai" && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  placeholder="Price ₹"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="touch-target rounded-xl border border-outline-variant px-3 font-mono text-sm outline-none focus:border-tertiary"
                />
                <input
                  type="text"
                  placeholder="UPI ID (optional)"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="touch-target rounded-xl border border-outline-variant px-3 text-sm outline-none focus:border-tertiary"
                />
              </div>
            )}

            {/* Privacy Controls: Public vs Private */}
            <div className="space-y-2 rounded-xl border border-primary/20 bg-mint-soft/60 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Lock className="h-3.5 w-3.5" />
                Privacy Controls (Public vs Private)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: "showName", on: "Name: Public", off: "Name: Private" },
                    { key: "showCity", on: "City: Public", off: "City: Private" },
                    { key: "showContact", on: "Contact: Public", off: "Contact: Private" },
                    { key: "allowComments", on: "Comments: On", off: "Comments: Off" },
                  ] as { key: keyof HunarPrivacy; on: string; off: string }[]
                ).map((item) => {
                  const isOn = privacy[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => togglePrivacy(item.key)}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] font-semibold transition active:scale-95 ${
                        isOn
                          ? "border-primary/40 bg-white text-primary"
                          : "border-secondary/40 bg-saffron-soft text-secondary"
                      }`}
                    >
                      {isOn ? (
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="truncate">{isOn ? item.on : item.off}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-on-surface-variant">
                When Name is Private, others see &ldquo;Anonymous Sangini&rdquo;. When Contact is Private, your WhatsApp &amp; UPI stay hidden.
              </p>
            </div>

            <button
              type="submit"
              className="touch-target w-full rounded-full bg-tertiary text-sm font-semibold text-white shadow-sm"
            >
              Publish 24-Hour Story (+15 Coins)
            </button>
          </form>
        )}

        {/* Kamai Order & Polite UPI Reminder Tracker (PRD table: hunar_orders) */}
        {activeTab === "kamai" && (
          <section className="space-y-2.5 rounded-2xl border border-secondary/30 bg-saffron-soft/45 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base text-on-surface">
                  Orders &amp; UPI Reminders
                </h2>
                <p className="text-[11px] text-on-surface-variant">
                  Track unpaid/paid orders from WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddOrder((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-secondary px-3 text-[11px] font-semibold text-white"
              >
                {showAddOrder ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {showAddOrder ? "Close" : "Add Order"}
              </button>
            </div>

            {showAddOrder && (
              <form
                onSubmit={handleCreateOrder}
                className="space-y-2 rounded-xl border border-secondary/25 bg-white p-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Buyer name"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="min-h-[40px] rounded-lg border border-outline-variant px-2.5 text-xs outline-none focus:border-secondary"
                  />
                  <input
                    type="tel"
                    placeholder="WhatsApp (91...)"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    className="min-h-[40px] rounded-lg border border-outline-variant px-2.5 text-xs outline-none focus:border-secondary"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    placeholder="Qty"
                    value={orderQty}
                    onChange={(e) => setOrderQty(e.target.value)}
                    className="min-h-[40px] rounded-lg border border-outline-variant px-2.5 font-mono text-xs outline-none focus:border-secondary"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Total ₹"
                    value={orderAmt}
                    onChange={(e) => setOrderAmt(e.target.value)}
                    className="min-h-[40px] rounded-lg border border-outline-variant px-2.5 font-mono text-xs outline-none focus:border-secondary"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] w-full rounded-full bg-secondary text-xs font-semibold text-white"
                >
                  Save Order
                </button>
              </form>
            )}

            <div className="space-y-2">
              {state.hunarOrders.map((ord) => {
                const paid = ord.paymentStatus === "paid";
                return (
                  <div
                    key={ord.id}
                    className="rounded-xl border border-outline-variant/60 bg-white p-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {ord.buyerName}{" "}
                          <span className="text-xs font-normal text-on-surface-variant">
                            • {ord.quantity}x
                          </span>
                        </p>
                        <p className="truncate text-[11px] text-on-surface-variant">
                          {ord.storyTitle} • Due {ord.deliveryDate}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-primary tabular-nums">
                        ₹{ord.totalAmount}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleHunarOrderPaid(ord.id)}
                        className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold ${
                          paid
                            ? "bg-mint-soft text-success"
                            : "bg-error-container text-on-error-container"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {paid ? "Paid" : "Unpaid (Tap to mark Paid)"}
                      </button>

                      {!paid && (
                        <button
                          type="button"
                          onClick={() =>
                            openWhatsApp(
                              `🌸 Namaste ${ord.buyerName}! Just a polite reminder for your Sangini order (${ord.quantity}x ${ord.storyTitle}) of *₹${ord.totalAmount}*.\nUPI ID: ${
                                ord.upiId || "meera.khakhra@upi"
                              }\nThank you so much! 🙏`,
                              ord.buyerPhone
                            )
                          }
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-full bg-voice-mic px-2.5 text-[11px] font-semibold text-white"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Polite Reminder
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => deleteHunarOrder(ord.id)}
                        aria-label="Delete order"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-error-container hover:text-error"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* My Hunar Album Feed */}
        {filteredPosts.length === 0 ? (
          <div className="rounded-2xl bg-surface-container-lowest p-6 text-center shadow-card">
            <p className="text-sm text-on-surface-variant">
              No stories in this tab yet. Tap &ldquo;+ Post&rdquo; to share your first!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPosts.map((post) => (
              <article
                key={post.id}
                className="overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-card"
              >
                <Link
                  href={`/story/${post.id}`}
                  className="relative flex h-64 w-full items-center justify-center overflow-hidden bg-neutral-900"
                >
                  {post.mediaType === "video" ? (
                    <video
                      src={post.imageDataUrl}
                      muted
                      playsInline
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <>
                      {/* Soft blurred background fill so any photo aspect ratio looks polished */}
                      <img
                        src={
                          post.id === "hunar-rangoli-1"
                            ? STITCH_MEDIA.bandhaniArtwork
                            : post.id === "hunar-tip-2"
                            ? STITCH_MEDIA.hunarThumb
                            : post.id === "hunar-kamai-3"
                            ? STITCH_MEDIA.moongChilla
                            : post.imageDataUrl
                        }
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-md"
                      />
                      <img
                        src={
                          post.id === "hunar-rangoli-1"
                            ? STITCH_MEDIA.bandhaniArtwork
                            : post.id === "hunar-tip-2"
                            ? STITCH_MEDIA.hunarThumb
                            : post.id === "hunar-kamai-3"
                            ? STITCH_MEDIA.moongChilla
                            : post.imageDataUrl
                        }
                        alt={post.title}
                        className="relative z-10 h-full w-full object-contain"
                      />
                    </>
                  )}
                  <span className="absolute left-3 top-3 z-20 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                    <Clock className="h-3 w-3" />
                    {formatTimeLeft(post.expiresAt, nowMs)}
                  </span>
                  {post.price && (
                    <span className="absolute right-3 top-3 z-20 rounded-full bg-secondary-container px-2.5 py-1 font-mono text-xs font-bold text-on-secondary-container">
                      ₹{post.price}
                    </span>
                  )}
                </Link>

                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-heading text-base text-on-surface">{post.title}</h3>
                      <p className="text-[11px] text-on-surface-variant">
                        By {post.privacy?.showName === false ? "Anonymous Sangini" : post.authorName}
                        {post.privacy?.showCity === false ? "" : ` • ${post.city}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => likeHunar(post.id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-saffron-soft px-2.5 text-xs font-semibold text-secondary"
                    >
                      <Heart className="h-3.5 w-3.5 fill-secondary" />
                      {post.likes}
                    </button>
                  </div>

                  <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
                    {post.description}
                  </p>

                  {post.privacy &&
                    (!post.privacy.showName ||
                      !post.privacy.showCity ||
                      !post.privacy.showContact ||
                      !post.privacy.allowComments) && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {!post.privacy.showName && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-saffron-soft px-2 py-0.5 text-[10px] font-medium text-secondary">
                            <Lock className="h-2.5 w-2.5" /> Name Private
                          </span>
                        )}
                        {!post.privacy.showCity && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-saffron-soft px-2 py-0.5 text-[10px] font-medium text-secondary">
                            <Lock className="h-2.5 w-2.5" /> City Private
                          </span>
                        )}
                        {!post.privacy.showContact && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-saffron-soft px-2 py-0.5 text-[10px] font-medium text-secondary">
                            <Lock className="h-2.5 w-2.5" /> Contact Private
                          </span>
                        )}
                        {!post.privacy.allowComments && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-saffron-soft px-2 py-0.5 text-[10px] font-medium text-secondary">
                            <Lock className="h-2.5 w-2.5" /> Comments Off
                          </span>
                        )}
                      </div>
                    )}

                  {post.upiId && post.privacy?.showContact !== false && (
                    <p className="mt-2 rounded-lg bg-mint-soft px-2.5 py-1 font-mono text-[11px] text-primary">
                      UPI: {post.upiId}
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    <Link
                      href={`/story/${post.id}`}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-tertiary text-[11px] font-semibold text-white"
                    >
                      Open Story
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRepost(post.id)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-surface-container-low text-[11px] font-semibold text-on-surface"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Repost
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsApp(
                          `🌸 Check out "${post.title}" by ${post.authorName} on Sangini Mera Hunar! ${
                            post.price ? `(₹${post.price})` : ""
                          }\nView live story: ${
                            typeof window !== "undefined"
                              ? `${window.location.origin}/story/${post.id}`
                              : ""
                          }`
                        )
                      }
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-voice-mic text-[11px] font-semibold text-white"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
