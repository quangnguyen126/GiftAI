import { useEffect, useState } from "react";
import { API_URL } from "./config";

export interface GiftReminder {
  id: number | string;
  person_name: string;
  relationship: string;
  gender: string;
  age_range: string;
  occasion: string;
  event_date: string; // YYYY-MM-DD
  budget: string;
  interests: string[];
  note?: string;
}

interface RemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string | null;
  reminders: GiftReminder[];
  onRemindersChange: (next: GiftReminder[]) => void;
  onFindGiftForReminder: (r: GiftReminder) => void;
}

export function getDaysUntilAnnualEvent(dateStr: string): number {
  if (!dateStr) return 999;
  const parts = dateStr.split("-").map(Number);
  if (parts.length < 3) return 999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), parts[1] - 1, parts[2]);
  if (target < today) {
    target = new Date(now.getFullYear() + 1, parts[1] - 1, parts[2]);
  }
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

const LOCAL_KEY = "giftfinder_reminders_v1";

export function loadLocalReminders(): GiftReminder[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalReminders(list: GiftReminder[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch {}
}

export default function RemindersModal({
  isOpen,
  onClose,
  token,
  reminders,
  onRemindersChange,
  onFindGiftForReminder,
}: RemindersModalProps) {
  const [personName, setPersonName] = useState("");
  const [relationship, setRelationship] = useState("Mẹ");
  const [gender, setGender] = useState("Nữ");
  const [ageRange, setAgeRange] = useState("");
  const [occasion, setOccasion] = useState("Sinh nhật");
  const [eventDate, setEventDate] = useState("");
  const [budget, setBudget] = useState("300.000đ - 500.000đ");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (!eventDate) {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      setEventDate(d.toISOString().slice(0, 10));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim() || !eventDate) return;
    setSaving(true);

    const payload = {
      person_name: personName.trim(),
      relationship,
      gender,
      age_range: ageRange,
      occasion,
      event_date: eventDate,
      budget,
      interests: note ? [note.trim()] : [],
      note: note.trim(),
    };

    try {
      if (token) {
        const res = await fetch(`${API_URL}/api/reminders`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.success && data.reminder) {
          onRemindersChange([...reminders, data.reminder]);
        }
      } else {
        const localItem: GiftReminder = { ...payload, id: `local_${Date.now()}` };
        const next = [...reminders, localItem];
        saveLocalReminders(next);
        onRemindersChange(next);
      }
      setPersonName("");
      setNote("");
    } catch (err) {
      console.error("Add reminder failed:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number | string) => {
    if (token && typeof id === "number") {
      await fetch(`${API_URL}/api/reminders/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    const next = reminders.filter((r) => r.id !== id);
    if (!token) saveLocalReminders(next);
    onRemindersChange(next);
  };

  const sortedReminders = [...reminders].sort(
    (a, b) => getDaysUntilAnnualEvent(a.event_date) - getDaysUntilAnnualEvent(b.event_date)
  );

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#fff",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "740px",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "24px",
          boxShadow: "0 24px 60px rgba(15, 23, 42, 0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid #f1f5f9",
            paddingBottom: "12px",
            marginBottom: "18px",
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", color: "#0f172a" }}>
              📅 Sổ Nhắc Lịch Sinh Nhật & Dịp Đặc Biệt
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
              Lưu ngày quan trọng của người thân — tự động đếm ngược & gợi ý quà 1 chạm!
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              border: "none",
              background: "#f1f5f9",
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        {/* FORM THÊM LỊCH NHẮC */}
        <form
          onSubmit={handleAdd}
          style={{
            background: "#f8fafc",
            borderRadius: "14px",
            padding: "16px",
            marginBottom: "20px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: "10px",
          }}
        >
          <input
            type="text"
            placeholder="Tên người nhận (vd: Mẹ Lan) *"
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            required
            style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
          />
          <select
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
          >
            <option>Mẹ</option>
            <option>Bố</option>
            <option>Bạn gái</option>
            <option>Bạn trai</option>
            <option>Vợ</option>
            <option>Chồng</option>
            <option>Con gái</option>
            <option>Con trai</option>
            <option>Em gái</option>
            <option>Em trai</option>
            <option>Ông / Bà</option>
            <option>Bạn thân / Bạn bè</option>
            <option>Sếp / Quản lý</option>
          </select>
          <select
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
          >
            <option value="">Giới tính</option>
            <option>Nữ</option>
            <option>Nam</option>
          </select>
          <select
            value={ageRange}
            onChange={(e) => setAgeRange(e.target.value)}
            style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
          >
            <option value="">Độ tuổi</option>
            <option>Dưới 6 tuổi (Mầm non)</option>
            <option>6 - 11 tuổi (Tiểu học)</option>
            <option>12 - 17 tuổi (Học sinh / Teen)</option>
            <option>18 - 25 tuổi</option>
            <option>26 - 35 tuổi</option>
            <option>36 - 50 tuổi (Trung niên)</option>
            <option>Trên 50 tuổi (Người lớn tuổi)</option>
          </select>
          <select
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
          >
            <option>Sinh nhật</option>
            <option>Kỷ niệm ngày yêu / ngày cưới</option>
            <option>Ngày Phụ nữ 20/10</option>
            <option>Quốc tế Phụ nữ 8/3</option>
            <option>Valentine 14/2</option>
            <option>Giáng sinh</option>
            <option>Phục sinh (Easter)</option>
            <option>Ngày của Con trai (Boy's Day 19/11)</option>
          </select>
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            required
            style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
          />
          <select
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
          >
            <option value="">Ngân sách linh hoạt</option>
            <option>Dưới 100.000đ</option>
            <option>100.000đ - 300.000đ</option>
            <option>300.000đ - 500.000đ</option>
            <option>500.000đ - 1.000.000đ</option>
            <option>Trên 1.000.000đ</option>
          </select>
          <input
            type="text"
            placeholder="Sở thích (vd: thích gaming, trà, vẽ...)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "13px" }}
          />
          <button
            type="submit"
            disabled={saving}
            style={{
              gridColumn: "1 / -1",
              background: "linear-gradient(135deg, #ff4f70, #ff7a59)",
              color: "#fff",
              border: "none",
              borderRadius: "10px",
              padding: "11px 16px",
              fontWeight: 600,
              cursor: "pointer",
              fontSize: "14px",
            }}
          >
            {saving ? "Đang lưu..." : "➕ Thêm vào sổ nhắc lịch"}
          </button>
        </form>

        {/* DANH SÁCH LỊCH SẮP TỚI */}
        {sortedReminders.length === 0 ? (
          <div style={{ textAlign: "center", padding: "28px 16px", color: "#64748b", fontSize: "14px" }}>
            Chưa có lịch nhắc nào. Hãy thêm sinh nhật bố mẹ, người yêu hoặc con cái để không bao giờ quên nhé! 🎂
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {sortedReminders.map((r) => {
              const days = getDaysUntilAnnualEvent(r.event_date);
              const badgeColor =
                days <= 7 ? "#dc2626" : days <= 30 ? "#d97706" : "#0284c7";
              const badgeBg =
                days <= 7 ? "#fef2f2" : days <= 30 ? "#fffbeb" : "#f0f9ff";

              return (
                <div
                  key={r.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "14px",
                    padding: "14px 16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "15px", color: "#0f172a" }}>{r.person_name}</strong>
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 700,
                          color: badgeColor,
                          background: badgeBg,
                          padding: "2px 9px",
                          borderRadius: "999px",
                        }}
                      >
                        {days === 0 ? "🎉 Hôm nay!" : `⏳ Còn ${days} ngày`}
                      </span>
                    </div>
                    <div style={{ fontSize: "13px", color: "#64748b", marginTop: "4px" }}>
                      {r.occasion} • {r.relationship}
                      {r.age_range ? ` (${r.age_range})` : ""} • Ngày {r.event_date}
                      {r.budget ? ` • ${r.budget}` : ""}
                      {r.note ? ` • Sở thích: ${r.note}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      onClick={() => {
                        onFindGiftForReminder(r);
                        onClose();
                      }}
                      style={{
                        background: "#ff4f70",
                        color: "#fff",
                        border: "none",
                        borderRadius: "999px",
                        padding: "8px 14px",
                        fontSize: "13px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      🎁 Gợi ý quà ngay
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id)}
                      title="Xóa"
                      style={{
                        background: "#f1f5f9",
                        color: "#64748b",
                        border: "none",
                        borderRadius: "999px",
                        padding: "8px 11px",
                        cursor: "pointer",
                      }}
                    >
                      🗑
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
