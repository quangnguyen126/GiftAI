import { useState, useEffect, useMemo } from "react";
import {
  Heart,
  Eye,
  Copy,
  ExternalLink,
  Trash2,
  X,
  Plus,
  Check,
  MessageCircleHeart,
  RefreshCw,
} from "lucide-react";
import type { MemoryBox, MemoryBoxReaction } from "./types";
import { API_URL } from "./config";
import "./MyMemoryBoxesModal.css";

interface MyMemoryBoxesModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string | null;
  onOpenViewer: (shareCode: string) => void;
  onCreateNew: () => void;
  onReactionsSynced?: (totalReactions: number) => void;
}

interface InboxReactionItem extends MemoryBoxReaction {
  boxId: number;
  boxTitle: string;
  boxOccasion: string;
  shareCode: string;
  recipientName: string;
}

function formatReactionTime(isoStr: string) {
  try {
    const d = new Date(isoStr);
    return d.toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function MyMemoryBoxesModal({
  isOpen,
  onClose,
  token,
  onOpenViewer,
  onCreateNew,
  onReactionsSynced,
}: MyMemoryBoxesModalProps) {
  const [boxes, setBoxes] = useState<MemoryBox[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const [activeTab, setActiveTab] = useState<"boxes" | "replies">("boxes");
  const [expandedBoxIds, setExpandedBoxIds] = useState<Set<number>>(new Set());

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3000);
  };

  const fetchBoxes = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/memory-box/user/my-boxes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.boxes)) {
        const normalized: MemoryBox[] = data.boxes.map((b: MemoryBox) => ({
          ...b,
          reactions: Array.isArray(b.reactions) ? b.reactions : [],
        }));
        setBoxes(normalized);
        const total = normalized.reduce(
          (acc, b) => acc + (b.reactions ? b.reactions.length : 0),
          0
        );
        if (onReactionsSynced) onReactionsSynced(total);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchBoxes();
    }
  }, [isOpen, token]);

  const allReplies = useMemo<InboxReactionItem[]>(() => {
    const items: InboxReactionItem[] = [];
    for (const b of boxes) {
      const list = Array.isArray(b.reactions) ? b.reactions : [];
      for (const r of list) {
        items.push({
          ...r,
          boxId: b.id,
          boxTitle: b.title,
          boxOccasion: b.occasion,
          shareCode: b.share_code,
          recipientName: b.recipient_name,
        });
      }
    }
    items.sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
    return items;
  }, [boxes]);

  const toggleExpandBox = (id: number) => {
    setExpandedBoxIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyLink = (shareCode: string) => {
    const url = `${window.location.origin}/?box=${shareCode}`;
    navigator.clipboard.writeText(url);
    setCopiedCode(shareCode);
    showToast("📋 Đã sao chép liên kết hộp quà!");
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleDeleteBox = async (id: number) => {
    if (!confirm("Bạn có chắc chắn muốn xóa hộp quà kỷ niệm này không?")) return;
    try {
      const res = await fetch(`${API_URL}/api/memory-box/user/my-boxes/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setBoxes((prev) => {
          const next = prev.filter((b) => b.id !== id);
          const total = next.reduce(
            (acc, b) => acc + (b.reactions ? b.reactions.length : 0),
            0
          );
          if (onReactionsSynced) onReactionsSynced(total);
          return next;
        });
        showToast("🗑️ Đã xóa hộp quà kỷ niệm.");
      }
    } catch {
      showToast("⚠️ Không thể xóa lúc này.");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="my-boxes-overlay" onClick={onClose}>
      <div className="my-boxes-modal" onClick={(e) => e.stopPropagation()}>
        {toastMsg && <div className="my-boxes-toast">{toastMsg}</div>}

        <div className="my-boxes-header">
          <div className="my-boxes-title-group">
            <div className="my-boxes-icon">🎁</div>
            <div>
              <h2 className="my-boxes-title">Hộp Quà Kỷ Niệm Của Tôi</h2>
              <p className="my-boxes-subtitle">
                Quản lý hộp quà đã gửi, theo dõi lượt mở, lượt thả tim và đọc phản hồi từ người nhận
              </p>
            </div>
          </div>
          <button className="my-boxes-close-btn" onClick={onClose} title="Đóng">
            <X size={20} />
          </button>
        </div>

        {/* TABS */}
        <div className="my-boxes-tabs">
          <button
            className={`my-boxes-tab-btn ${activeTab === "boxes" ? "active" : ""}`}
            onClick={() => setActiveTab("boxes")}
          >
            🎁 Hộp quà đã tạo ({boxes.length})
          </button>
          <button
            className={`my-boxes-tab-btn ${activeTab === "replies" ? "active" : ""}`}
            onClick={() => setActiveTab("replies")}
          >
            <MessageCircleHeart size={15} /> Phản hồi từ người nhận
            {allReplies.length > 0 && (
              <span className="tab-count-badge">{allReplies.length}</span>
            )}
          </button>
        </div>

        <div className="my-boxes-body">
          <div className="my-boxes-actions-bar">
            <span className="boxes-count-label">
              {activeTab === "boxes" ? (
                <>
                  Tổng số: <strong>{boxes.length}</strong> hộp quà •{" "}
                  <strong>{allReplies.length}</strong> phản hồi nhận được
                </>
              ) : (
                <>
                  Hộp thư cảm xúc: <strong>{allReplies.length}</strong> lời nhắn từ người nhận
                </>
              )}
            </span>
            <div className="my-boxes-bar-btns">
              <button
                className="refresh-boxes-btn"
                onClick={fetchBoxes}
                disabled={loading}
                title="Kiểm tra phản hồi mới"
              >
                <RefreshCw size={14} className={loading ? "spin-icon" : ""} /> Làm mới
              </button>
              <button
                className="new-box-btn"
                onClick={() => {
                  onClose();
                  onCreateNew();
                }}
              >
                <Plus size={16} /> Tạo Hộp Quà Mới
              </button>
            </div>
          </div>

          {loading ? (
            <div className="my-boxes-loading">
              <div className="loading-spinner" />
              <p>Đang tải danh sách hộp quà & phản hồi...</p>
            </div>
          ) : activeTab === "replies" ? (
            allReplies.length === 0 ? (
              <div className="my-boxes-empty">
                <div className="empty-box-icon">💌</div>
                <h3>Chưa có phản hồi nào từ người nhận</h3>
                <p>
                  Khi người nhận mở liên kết hộp quà kỷ niệm và viết lời cảm ơn gửi lại, toàn bộ phản hồi sẽ hiển thị ngay tại đây!
                </p>
              </div>
            ) : (
              <div className="replies-inbox-list">
                {allReplies.map((r) => (
                  <div key={`${r.boxId}-${r.id}`} className="reply-inbox-card">
                    <div className="reply-inbox-top">
                      <div className="reply-sender-pill">
                        <MessageCircleHeart size={14} />
                        <strong>{r.from || r.recipientName}</strong>
                      </div>
                      <span className="reply-time">
                        {formatReactionTime(r.created_at)}
                      </span>
                    </div>

                    <p className="reply-message-text">“{r.text}”</p>

                    <div className="reply-inbox-footer">
                      <span className="reply-box-ref">
                        🎁 Từ hộp: <strong>{r.boxTitle}</strong> ({r.boxOccasion})
                      </span>
                      <button
                        className="reply-open-box-btn"
                        onClick={() => {
                          onClose();
                          onOpenViewer(r.shareCode);
                        }}
                      >
                        <ExternalLink size={13} /> Mở hộp quà
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : boxes.length === 0 ? (
            <div className="my-boxes-empty">
              <div className="empty-box-icon">🎁</div>
              <h3>Chưa có hộp quà kỷ niệm nào</h3>
              <p>
                Hãy tạo ngay một chiếc hộp quà 3D bất ngờ kèm bức tâm thư yêu thương để chia sẻ tới người thân!
              </p>
              <button
                className="create-first-box-btn"
                onClick={() => {
                  onClose();
                  onCreateNew();
                }}
              >
                <Plus size={18} /> Tạo Hộp Quà Kỷ Niệm Đầu Tiên
              </button>
            </div>
          ) : (
            <div className="boxes-list-grid">
              {boxes.map((b) => {
                const boxReplies = Array.isArray(b.reactions)
                  ? [...b.reactions].reverse()
                  : [];
                const isExpanded = expandedBoxIds.has(b.id);
                const visibleReplies = isExpanded
                  ? boxReplies
                  : boxReplies.slice(0, 2);

                return (
                  <div key={b.id} className="box-item-card">
                    <div className="box-item-header">
                      <span className="box-item-occasion">{b.occasion}</span>
                      <span className="box-item-date">
                        {new Date(b.created_at).toLocaleDateString("vi-VN")}
                      </span>
                    </div>

                    <h3 className="box-item-title">{b.title}</h3>
                    <p className="box-item-names">
                      Gửi tới: <strong>{b.recipient_name}</strong>
                    </p>

                    <div className="box-item-stats">
                      <div className="stat-pill">
                        <Eye size={14} /> {b.unboxed_count} lượt mở
                      </div>
                      <div className="stat-pill hearts-pill">
                        <Heart size={14} /> {b.hearts_count} tim
                      </div>
                      <div
                        className={`stat-pill replies-pill ${
                          boxReplies.length > 0 ? "has-replies" : ""
                        }`}
                      >
                        <MessageCircleHeart size={14} /> {boxReplies.length} phản hồi
                      </div>
                    </div>

                    {/* PHẢN HỒI NGƯỜI NHẬN NGAY TRÊN THẺ HỘP QUÀ */}
                    {boxReplies.length > 0 && (
                      <div className="box-inline-replies">
                        <div className="box-inline-replies-title">
                          💌 Phản hồi từ người nhận:
                        </div>
                        {visibleReplies.map((r) => (
                          <div key={r.id} className="box-inline-reply-row">
                            <div className="box-inline-reply-head">
                              <strong>{r.from || b.recipient_name}</strong>
                              <span>{formatReactionTime(r.created_at)}</span>
                            </div>
                            <p className="box-inline-reply-text">“{r.text}”</p>
                          </div>
                        ))}
                        {boxReplies.length > 2 && (
                          <button
                            className="toggle-replies-btn"
                            onClick={() => toggleExpandBox(b.id)}
                          >
                            {isExpanded
                              ? "Thu gọn phản hồi ▲"
                              : `Xem tất cả ${boxReplies.length} phản hồi ▼`}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="box-item-actions">
                      <button
                        className="box-action-btn view-btn"
                        onClick={() => {
                          onClose();
                          onOpenViewer(b.share_code);
                        }}
                        title="Mở xem trang quà"
                      >
                        <ExternalLink size={15} /> Mở xem
                      </button>
                      <button
                        className="box-action-btn copy-btn"
                        onClick={() => handleCopyLink(b.share_code)}
                        title="Sao chép link chia sẻ"
                      >
                        {copiedCode === b.share_code ? (
                          <Check size={15} />
                        ) : (
                          <Copy size={15} />
                        )}
                        {copiedCode === b.share_code ? "Đã chép" : "Chép link"}
                      </button>
                      <button
                        className="box-action-btn delete-btn"
                        onClick={() => handleDeleteBox(b.id)}
                        title="Xóa hộp quà"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default MyMemoryBoxesModal;
