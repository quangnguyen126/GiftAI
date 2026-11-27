import { useEffect, useState } from "react";
import type { Product } from "./types";
import { API_URL } from "./config";

interface CompareItemAnalysis {
  id: string;
  highlight: string;
  pros: string[];
  cons: string[];
  bestFor: string;
  valueScore: number;
}

interface ComparisonResult {
  winnerId: string;
  verdict: string;
  items: CompareItemAnalysis[];
}

interface GiftCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  context: {
    description?: string;
    relationship?: string;
    gender?: string;
    age?: string;
    occasion?: string;
    budget?: string;
  };
  onRemoveProduct: (id: string) => void;
  onTrackClick?: (name: string) => void;
}

export default function GiftCompareModal({
  isOpen,
  onClose,
  products,
  context,
  onRemoveProduct,
  onTrackClick,
}: GiftCompareModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ComparisonResult | null>(null);

  const idsKey = products.map((p) => p.id).join("|");

  useEffect(() => {
    if (!isOpen || products.length < 2) {
      setResult(null);
      return;
    }

    let cancelled = false;
    const runCompare = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`${API_URL}/api/products/compare`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ products, context }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (data.success && data.comparison) {
          setResult(data.comparison);
        } else {
          setError(data.message || "Không thể so sánh sản phẩm.");
        }
      } catch {
        if (!cancelled) setError("Lỗi kết nối đến máy chủ AI.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    runCompare();
    return () => {
      cancelled = true;
    };
  }, [isOpen, idsKey]);

  if (!isOpen) return null;

  const formatVND = (price: number | null) =>
    price && price > 0 ? `${Math.round(price).toLocaleString("vi-VN")} ₫` : "Liên hệ";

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
        overflowY: "auto",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#ffffff",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "960px",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "24px",
          boxShadow: "0 25px 60px rgba(15, 23, 42, 0.3)",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "16px",
            borderBottom: "1px solid #f1f5f9",
            paddingBottom: "12px",
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", color: "#0f172a" }}>
              ⚖️ So sánh quà tặng thông minh bằng AI
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
              Đánh giá ưu/nhược điểm khách quan để bạn chốt món quà ưng ý nhất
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
              fontSize: "16px",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        {loading && (
          <div style={{ textAlign: "center", padding: "36px 16px" }}>
            <div className="spinner" style={{ margin: "0 auto 12px" }}></div>
            <p style={{ color: "#475569", fontWeight: 500 }}>
              🤖 AI đang phân tích và đối chiếu {products.length} món quà...
            </p>
          </div>
        )}

        {error && (
          <div className="error-box" style={{ marginBottom: "16px" }}>
            ⚠️ {error}
          </div>
        )}

        {!loading && result && (
          <div
            style={{
              background: "linear-gradient(135deg, #fff1f2, #fff7ed)",
              border: "1px solid #fecdd3",
              borderRadius: "14px",
              padding: "16px 18px",
              marginBottom: "20px",
            }}
          >
            <div style={{ fontWeight: 700, color: "#be123c", marginBottom: "6px", fontSize: "14px" }}>
              🏆 Kết luận từ Chuyên gia AI
            </div>
            <p style={{ margin: 0, color: "#334155", lineHeight: 1.6, fontSize: "14px" }}>
              {result.verdict}
            </p>
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(auto-fit, minmax(240px, 1fr))`,
            gap: "16px",
          }}
        >
          {products.map((product) => {
            const analysis = result?.items?.find((it) => String(it.id) === String(product.id));
            const isWinner = result && String(result.winnerId) === String(product.id);

            return (
              <div
                key={product.id}
                style={{
                  border: isWinner ? "2px solid #f43f5e" : "1px solid #e2e8f0",
                  borderRadius: "16px",
                  padding: "16px",
                  background: isWinner ? "#fffafb" : "#ffffff",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  position: "relative",
                }}
              >
                {isWinner && (
                  <span
                    style={{
                      position: "absolute",
                      top: "-11px",
                      left: "14px",
                      background: "linear-gradient(135deg, #f43f5e, #fb7185)",
                      color: "#fff",
                      fontSize: "11px",
                      fontWeight: 700,
                      padding: "3px 10px",
                      borderRadius: "999px",
                    }}
                  >
                    🏆 AI Khuyên Chọn
                  </span>
                )}

                <button
                  onClick={() => onRemoveProduct(product.id)}
                  title="Bỏ khỏi so sánh"
                  style={{
                    position: "absolute",
                    top: "10px",
                    right: "10px",
                    border: "none",
                    background: "#f1f5f9",
                    borderRadius: "50%",
                    width: "26px",
                    height: "26px",
                    cursor: "pointer",
                    fontSize: "12px",
                  }}
                >
                  ✕
                </button>

                <div style={{ height: "150px", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: "10px", background: "#f8fafc" }}>
                  {product.image ? (
                    <img
                      src={product.image}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      style={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }}
                    />
                  ) : (
                    <span style={{ fontSize: "40px" }}>🎁</span>
                  )}
                </div>

                <h4 style={{ margin: 0, fontSize: "14px", color: "#0f172a", lineHeight: 1.4 }}>
                  {product.name}
                </h4>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontWeight: 700, color: "#e11d48", fontSize: "16px" }}>
                    {formatVND(product.price)}
                  </span>
                  {analysis && (
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 700,
                        background: "#fef2f2",
                        color: "#be123c",
                        padding: "3px 8px",
                        borderRadius: "999px",
                      }}
                    >
                      ⭐ {analysis.valueScore}/100
                    </span>
                  )}
                </div>

                {analysis && (
                  <div style={{ fontSize: "13px", color: "#334155", display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ fontWeight: 600, color: "#0f172a" }}>✨ {analysis.highlight}</div>
                    <div>
                      <div style={{ fontWeight: 600, color: "#15803d", marginBottom: "2px" }}>Ưu điểm:</div>
                      <ul style={{ margin: 0, paddingLeft: "18px" }}>
                        {(analysis.pros || []).map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, color: "#b45309", marginBottom: "2px" }}>Lưu ý:</div>
                      <ul style={{ margin: 0, paddingLeft: "18px" }}>
                        {(analysis.cons || []).map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div style={{ background: "#f8fafc", padding: "8px 10px", borderRadius: "8px", fontSize: "12px" }}>
                      <strong>Hợp nhất:</strong> {analysis.bestFor}
                    </div>
                  </div>
                )}

                {product.url && (
                  <a
                    href={product.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onTrackClick?.(product.name)}
                    className="product-button"
                    style={{ marginTop: "auto", textAlign: "center" }}
                  >
                    Xem sản phẩm →
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
