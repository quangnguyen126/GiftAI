import {
  useRef,
  useState,
  useEffect,
  useCallback,
  lazy,
  Suspense,
  type KeyboardEvent,
} from "react";
import type { CardContext } from "./GreetingCardModal";
import {
  getDaysUntilAnnualEvent,
  loadLocalReminders,
  type GiftReminder,
} from "./RemindersModal";
import type { Product, User, SearchHistoryItem, FavoriteItem } from "./types";
import { API_URL } from "./config";
import "./App.css";

// Code Splitting (React.lazy): Tách các modal nặng & AdminDashboard khỏi bundle khởi động ban đầu
const GreetingCardModal = lazy(() => import("./GreetingCardModal"));
const MemoryBoxModal = lazy(() => import("./MemoryBoxModal"));
const MemoryBoxViewer = lazy(() => import("./MemoryBoxViewer"));
const MyMemoryBoxesModal = lazy(() => import("./MyMemoryBoxesModal"));
const AuthModal = lazy(() => import("./AuthModal"));
const UserHistoryModal = lazy(() => import("./UserHistoryModal"));
const UserFavoritesModal = lazy(() => import("./UserFavoritesModal"));
const AdminDashboard = lazy(() => import("./AdminDashboard"));
const GiftCompareModal = lazy(() => import("./GiftCompareModal"));
const RemindersModal = lazy(() => import("./RemindersModal"));

interface RecommendResponse {
  success: boolean;
  message?: string;
  historyId?: number;
  totalMatched?: number;
  elapsedMs?: number;

  ai?: {
    summary: string;
    items?: string[];
    keywords: string[];
    searchQueries: string[];
  };

  total: number;
  products: Product[];

  refreshAvailable?: boolean;
}

function App() {
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [relationship, setRelationship] = useState("");
  const [gender, setGender] = useState("");
  const [age, setAge] = useState("");
  const [occasion, setOccasion] = useState("");
  const [budget, setBudget] = useState("");

  const [interests, setInterests] = useState<string[]>([]);

  const [aiSummary, setAiSummary] = useState("");
  const [aiItems, setAiItems] = useState<string[]>([]);
  const [aiKeywords, setAiKeywords] = useState<string[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [shuffling, setShuffling] = useState(false);

  // Tinh chỉnh 1 chạm, sắp xếp, Dislike, So sánh AI, Sổ nhắc lịch
  const [refineMode, setRefineMode] = useState<"" | "cheaper" | "premium" | "practical" | "giftbox">("");
  const [sortBy, setSortBy] = useState<"relevance" | "price_asc" | "price_desc">("relevance");
  const [dislikedIds, setDislikedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("giftfinder_disliked_ids");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [compareProducts, setCompareProducts] = useState<Product[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [remindersModalOpen, setRemindersModalOpen] = useState(false);
  const [reminders, setReminders] = useState<GiftReminder[]>(() => loadLocalReminders());

  // State cho Greeting Card Modal
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [cardContext, setCardContext] = useState<CardContext>({});

  // State cho Memory Box (Hộp Quà Kỷ Niệm Ảo & Đếm Ngược)
  const [memoryBoxModalOpen, setMemoryBoxModalOpen] = useState(false);
  const [selectedProductForBox, setSelectedProductForBox] = useState<Product | null>(null);
  const [myMemoryBoxesOpen, setMyMemoryBoxesOpen] = useState(false);
  const [viewerShareCode, setViewerShareCode] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get("box");
    } catch {
      return null;
    }
  });

  const handleOpenMemoryBoxModal = (selectedProduct?: Product) => {
    setSelectedProductForBox(selectedProduct || null);
    setMemoryBoxModalOpen(true);
  };

  // =====================================================
  // AUTHENTICATION & USER STATE
  // =====================================================
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem("giftfinder_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem("giftfinder_token");
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"login" | "register">("login");
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [favoritesModalOpen, setFavoritesModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"store" | "admin">("store");
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [lastHistoryId, setLastHistoryId] = useState<number | null>(null);
  const [favoriteNames, setFavoriteNames] = useState<Set<string>>(new Set());

  // Lấy danh sách quà yêu thích của người dùng nếu đã đăng nhập
  const fetchFavorites = useCallback(async () => {
    if (!token) {
      setFavoriteNames(new Set());
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/user/favorites`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.favorites)) {
        setFavoriteNames(
          new Set(data.favorites.map((f: FavoriteItem) => f.product_name))
        );
      }
    } catch (err) {
      console.error("fetchFavorites error:", err);
    }
  }, [token, API_URL]);

  useEffect(() => {
    fetchFavorites();
  }, [fetchFavorites]);

  // Đánh thức Render backend ngay khi vừa mở Web/App để loại bỏ Cold Start 30-50s
  useEffect(() => {
    fetch(`${API_URL}/api/health`).catch(() => {});
  }, []);

  // Tải Sổ nhắc lịch sinh nhật/dịp đặc biệt
  useEffect(() => {
    if (!token) {
      setReminders(loadLocalReminders());
      return;
    }
    fetch(`${API_URL}/api/reminders`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.reminders)) {
          setReminders(data.reminders);
        }
      })
      .catch(() => {});
  }, [token]);

  const upcomingRemindersCount = reminders.filter(
    (r) => getDaysUntilAnnualEvent(r.event_date) <= 14
  ).length;

  const handleAuthSuccess = (newUser: User, newToken: string) => {
    setUser(newUser);
    setToken(newToken);
  };

  const handleLogout = () => {
    localStorage.removeItem("giftfinder_token");
    localStorage.removeItem("giftfinder_user");
    setUser(null);
    setToken(null);
    setViewMode("store");
    setFavoriteNames(new Set());
  };

  // Lưu hoặc xóa quà yêu thích
  const toggleFavorite = async (product: Product) => {
    if (!user || !token) {
      setAuthModalTab("login");
      setAuthModalOpen(true);
      return;
    }

    const isFav = favoriteNames.has(product.name);
    if (isFav) {
      try {
        const res = await fetch(`${API_URL}/api/user/favorites`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.favorites)) {
          const found = data.favorites.find(
            (f: FavoriteItem) => f.product_name === product.name
          );
          if (found) {
            await fetch(`${API_URL}/api/user/favorites/${found.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        }
      } catch (e) {
        console.error(e);
      }
      setFavoriteNames((prev) => {
        const next = new Set(prev);
        next.delete(product.name);
        return next;
      });
    } else {
      try {
        await fetch(`${API_URL}/api/user/favorites`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            product_name: product.name,
            product_price: product.price,
            product_image: product.image,
            product_url: product.url,
            platform: product.platform || product.source || "lazada",
            score: product.score || 0,
          }),
        });
        setFavoriteNames((prev) => new Set(prev).add(product.name));
      } catch (e) {
        console.error(e);
      }
    }
  };

  // Ghi nhận lượt click vào sản phẩm để thống kê cho trang Admin
  const trackProductClick = (productName: string) => {
    if (!productName) return;
    fetch(`${API_URL}/api/products/click`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productName }),
    }).catch(() => {});
  };

  // Tìm lại từ lịch sử
  const handleRerunSearch = (item: SearchHistoryItem) => {
    setSearch(item.query_text || "");
    setRelationship(item.relationship || "");
    setGender(item.gender || "");
    setAge(item.age_range || "");
    setOccasion(item.occasion || "");
    setBudget(item.budget || "");
    const loadedInterests = Array.isArray(item.interests) ? item.interests : [];
    setInterests(loadedInterests);

    window.scrollTo({ top: 350, behavior: "smooth" });
    recommendGifts(
      item.query_text || "",
      item.relationship || "",
      item.gender || "",
      item.age_range || "",
      item.occasion || "",
      item.budget || "",
      loadedInterests
    );
  };

  const handleOpenCardModal = (selectedProduct?: Product) => {
    setCardContext({
      occasion:
        occasion || (search.toLowerCase().includes("sinh nhật") ? "Sinh nhật" : ""),
      relationship: relationship || "",
      gender: gender || "",
      age: age || "",
      interests: interests,
      description: search,
      giftName: selectedProduct ? selectedProduct.name : "",
      giftPrice: selectedProduct ? selectedProduct.price : null,
      giftImage: selectedProduct ? selectedProduct.image : null,
    });
    setCardModalOpen(true);
  };

  // Dùng để tránh request refresh cũ ghi đè kết quả tìm kiếm mới & hủy request cũ tiết kiệm băng thông
  const requestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const shownIdsByQueryRef = useRef<Map<string, string[]>>(new Map());
  const lastRequestPayloadRef = useRef<{
    description: string;
    relationship: string;
    gender: string;
    age: string;
    occasion: string;
    budget: string;
    interests: string[];
  } | null>(null);

  const buildQuerySignature = (payload: {
    description: string;
    relationship: string;
    gender: string;
    age: string;
    occasion: string;
    budget: string;
    interests: string[];
  }) =>
    [
      payload.description.trim().toLowerCase(),
      payload.relationship,
      payload.gender,
      payload.age,
      payload.occasion,
      payload.budget,
      [...payload.interests].sort().join(","),
    ].join("|");

  // =====================================================
  // AI RECOMMENDATION (TỨC THÌ < 50ms + AI TINH CHỈNH ~1s + CHỐNG TRÙNG LẶP)
  // =====================================================

  const recommendGifts = async (
    description: string,
    customRelationship = relationship,
    customGender = gender,
    customAge = age,
    customOccasion = occasion,
    customBudget = budget,
    customInterests = interests,
    customRefineMode: "" | "cheaper" | "premium" | "practical" | "giftbox" = "",
    customSortBy: "relevance" | "price_asc" | "price_desc" = sortBy,
  ) => {
    const value = description.trim();

    if (
      !value &&
      !customRelationship &&
      !customGender &&
      !customAge &&
      !customOccasion &&
      !customBudget &&
      customInterests.length === 0
    ) {
      return;
    }

    // Hủy các request đang chạy của lần tìm trước để web/app phản hồi tức thì
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Tạo ID cho lần tìm kiếm hiện tại
    const currentRequestId = ++requestIdRef.current;

    setLoading(true);
    setRefreshing(false);
    setShuffling(false);
    setError("");
    setSearched(true);
    setRefineMode(customRefineMode);

    setProducts([]);
    setAiSummary("");
    setAiItems([]);
    setAiKeywords([]);
    setTotalMatched(0);

    const requestBody = {
      description: value,
      relationship: customRelationship || "",
      gender: customGender || "",
      age: customAge || "",
      occasion: customOccasion || "",
      budget: customBudget || "",
      interests: customInterests,
    };

    lastRequestPayloadRef.current = requestBody;
    const querySig = `${buildQuerySignature(requestBody)}|${customRefineMode}`;
    const prevShownIds = shownIdsByQueryRef.current.get(querySig) || [];
    const variationSeed = Date.now();

    try {
      // =================================================
      // BƯỚC 1: CACHE RAM (GỢI Ý TỨC THÌ < 50ms)
      // =================================================

      const requestHeaders: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        requestHeaders["Authorization"] = `Bearer ${token}`;
      }

      const cacheResponse = await fetch(`${API_URL}/api/recommend`, {
        method: "POST",
        headers: requestHeaders,
        signal: controller.signal,
        body: JSON.stringify({
          ...requestBody,
          mode: "cache",
          excludeIds: prevShownIds,
          dislikedIds,
          refineMode: customRefineMode,
          sortBy: customSortBy,
          variationSeed,
        }),
      });

      const cacheData: RecommendResponse = await cacheResponse
        .json()
        .catch(() => ({
          success: false,
          message: "Backend trả về dữ liệu không hợp lệ.",
          total: 0,
          products: [],
        }));

      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      if (!cacheResponse.ok) {
        throw new Error(
          cacheData.message || "Không thể kết nối đến AI backend.",
        );
      }

      if (!cacheData.success) {
        throw new Error(
          cacheData.message || "Không thể lấy dữ liệu từ backend.",
        );
      }

      if (cacheData.historyId) {
        setLastHistoryId(cacheData.historyId);
      }

      // =================================================
      // HIỂN THỊ KẾT QUẢ TỨC THÌ NGAY LẬP TỨC
      // =================================================

      setAiSummary(cacheData.ai?.summary || "");
      setAiItems(cacheData.ai?.items || []);
      setAiKeywords(cacheData.ai?.keywords || []);
      setTotalMatched(cacheData.totalMatched || cacheData.total || 0);

      const cachedProducts = Array.isArray(cacheData.products)
        ? cacheData.products
        : [];

      setProducts(cachedProducts);

      // Ghi nhớ IDs vừa hiển thị để lần tìm sau hoặc bấm "Gợi ý khác" không lặp lại
      if (cachedProducts.length > 0) {
        const mergedShown = Array.from(
          new Set([...prevShownIds, ...cachedProducts.map((p) => String(p.id))])
        );
        // Nếu đã xem quá nhiều (gần hết pool), giữ lại 8 món gần nhất để xoay vòng tự nhiên
        const cappedShown =
          cacheData.totalMatched && mergedShown.length >= cacheData.totalMatched - 4
            ? cachedProducts.map((p) => String(p.id))
            : mergedShown.slice(-48);
        shownIdsByQueryRef.current.set(querySig, cappedShown);
      }

      setLoading(false);

      // Nếu backend đã trả kết quả chuẩn AI từ LRU Cache (refreshAvailable === false) -> KHÔNG cần gọi request thứ 2!
      if (cacheData.refreshAvailable === false && cachedProducts.length > 0) {
        return;
      }

      // =================================================
      // BƯỚC 2: REFRESH (1 LẦN GỌI AI DUY NHẤT ĐỂ TINH CHỈNH & VIẾT LÝ DO)
      // =================================================

      setRefreshing(true);

      try {
        const refreshResponse = await fetch(`${API_URL}/api/recommend`, {
          method: "POST",
          headers: requestHeaders,
          signal: controller.signal,
          body: JSON.stringify({
            ...requestBody,
            mode: "refresh",
            ai: cacheData.ai || undefined,
            searchQueries: cacheData.ai?.searchQueries || undefined,
            historyId: cacheData.historyId || lastHistoryId || undefined,
            excludeIds: prevShownIds,
            dislikedIds,
            refineMode: customRefineMode,
            sortBy: customSortBy,
            variationSeed,
          }),
        });

        const refreshData: RecommendResponse = await refreshResponse
          .json()
          .catch(() => ({
            success: false,
            message: "Backend trả về dữ liệu không hợp lệ.",
            total: 0,
            products: [],
          }));

        if (currentRequestId !== requestIdRef.current) {
          return;
        }

        if (!refreshResponse.ok || !refreshData.success) {
          throw new Error(refreshData.message || "Không thể tinh chỉnh gợi ý.");
        }

        setAiSummary(refreshData.ai?.summary || cacheData.ai?.summary || "");
        setAiItems(refreshData.ai?.items || cacheData.ai?.items || []);
        setAiKeywords(refreshData.ai?.keywords || cacheData.ai?.keywords || []);
        if (refreshData.totalMatched) {
          setTotalMatched(refreshData.totalMatched);
        }

        if (
          Array.isArray(refreshData.products) &&
          refreshData.products.length > 0
        ) {
          setProducts(refreshData.products);
          const curShown = shownIdsByQueryRef.current.get(querySig) || [];
          const nextShown = Array.from(
            new Set([...curShown, ...refreshData.products.map((p) => String(p.id))])
          ).slice(-48);
          shownIdsByQueryRef.current.set(querySig, nextShown);
        }
      } catch (refreshError) {
        if ((refreshError as Error)?.name === "AbortError") {
          return;
        }
        if (currentRequestId === requestIdRef.current) {
          console.warn("Refresh thất bại, giữ nguyên sản phẩm cache.", refreshError);
        }
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setRefreshing(false);
        }
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        return;
      }
      console.error("Recommendation Error:", err);

      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      setProducts([]);
      setAiSummary("");
      setAiKeywords([]);

      setError(
        err instanceof Error
          ? err.message
          : "Không thể kết nối đến AI backend. Hãy kiểm tra Node.js backend đang chạy.",
      );

      setLoading(false);
      setRefreshing(false);
    }
  };

  // =====================================================
  // ĐỔI BỘ GỢI Ý KHÁC TỨC THÌ (< 50ms, KHÔNG LẶP LẠI MÓN CŨ)
  // =====================================================

  const handleShuffleGifts = async () => {
    const payload = lastRequestPayloadRef.current;
    if (!payload || shuffling || loading) return;

    const querySig = buildQuerySignature(payload);
    const alreadyShown = Array.from(
      new Set([
        ...(shownIdsByQueryRef.current.get(querySig) || []),
        ...products.map((p) => String(p.id)),
      ])
    );

    setShuffling(true);
    try {
      const requestHeaders: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        requestHeaders["Authorization"] = `Bearer ${token}`;
      }

      const res = await fetch(`${API_URL}/api/recommend`, {
        method: "POST",
        headers: requestHeaders,
        body: JSON.stringify({
          ...payload,
          mode: "shuffle",
          excludeIds: alreadyShown,
          dislikedIds,
          refineMode,
          sortBy,
          variationSeed: Date.now(),
        }),
      });

      const data: RecommendResponse = await res.json();
      if (data.success && Array.isArray(data.products) && data.products.length > 0) {
        setProducts(data.products);
        if (data.totalMatched) setTotalMatched(data.totalMatched);

        const nextShown = Array.from(
          new Set([...alreadyShown, ...data.products.map((p) => String(p.id))])
        );
        const resetIfFull =
          data.totalMatched && nextShown.length >= data.totalMatched - 4
            ? data.products.map((p) => String(p.id))
            : nextShown.slice(-64);
        shownIdsByQueryRef.current.set(querySig, resetIfFull);
      }
    } catch (err) {
      console.error("Shuffle gifts error:", err);
    } finally {
      setShuffling(false);
    }
  };

  const handleResetFilters = () => {
    setRelationship("");
    setGender("");
    setAge("");
    setOccasion("");
    setBudget("");
    setInterests([]);
    setRefineMode("");
  };

  // Tinh chỉnh 1 chạm (Rẻ hơn / Sang trọng hơn / Thiết thực hơn / Có hộp quà)
  const handleQuickRefine = (nextMode: "cheaper" | "premium" | "practical" | "giftbox") => {
    const payload = lastRequestPayloadRef.current;
    if (!payload) return;
    const toggled = refineMode === nextMode ? "" : nextMode;
    recommendGifts(
      payload.description,
      payload.relationship,
      payload.gender,
      payload.age,
      payload.occasion,
      payload.budget,
      payload.interests,
      toggled,
      sortBy
    );
  };

  // Sắp xếp nhanh trực tiếp trên kết quả
  const handleSortChange = (nextSort: "relevance" | "price_asc" | "price_desc") => {
    setSortBy(nextSort);
    setProducts((prev) => {
      const copy = [...prev];
      if (nextSort === "price_asc") {
        copy.sort((a, b) => (a.price || 0) - (b.price || 0));
      } else if (nextSort === "price_desc") {
        copy.sort((a, b) => (b.price || 0) - (a.price || 0));
      } else {
        copy.sort((a, b) => (b.score || 0) - (a.score || 0));
      }
      return copy;
    });
  };

  // Bấm "👎 Không hợp" -> ẩn ngay và không gợi ý lại
  const handleDislikeProduct = (productId: string) => {
    const pid = String(productId);
    setDislikedIds((prev) => {
      const next = Array.from(new Set([...prev, pid])).slice(-120);
      try {
        localStorage.setItem("giftfinder_disliked_ids", JSON.stringify(next));
      } catch {}
      return next;
    });
    setProducts((prev) => prev.filter((p) => String(p.id) !== pid));
    setCompareProducts((prev) => prev.filter((p) => String(p.id) !== pid));
  };

  // Chọn/bỏ chọn sản phẩm để so sánh bằng AI (tối đa 3 món)
  const toggleCompareProduct = (product: Product) => {
    setCompareProducts((prev) => {
      const exists = prev.some((p) => String(p.id) === String(product.id));
      if (exists) return prev.filter((p) => String(p.id) !== String(product.id));
      if (prev.length >= 3) return [...prev.slice(1), product];
      return [...prev, product];
    });
  };

  // Tìm quà 1 chạm từ Sổ nhắc lịch
  const handleFindGiftForReminder = (r: GiftReminder) => {
    const queryDesc = [
      `Quà ${r.occasion || "sinh nhật"} cho ${r.relationship || r.person_name}`,
      r.age_range ? `(${r.age_range})` : "",
      r.note ? `thích ${r.note}` : "",
    ]
      .filter(Boolean)
      .join(" ");

    setSearch(queryDesc);
    setRelationship(r.relationship || "");
    setGender(r.gender || "");
    setAge(r.age_range || "");
    setOccasion(r.occasion || "");
    setBudget(r.budget || "");
    setInterests(Array.isArray(r.interests) ? r.interests : []);

    window.scrollTo({ top: 350, behavior: "smooth" });
    recommendGifts(
      queryDesc,
      r.relationship || "",
      r.gender || "",
      r.age_range || "",
      r.occasion || "",
      r.budget || "",
      Array.isArray(r.interests) ? r.interests : []
    );
  };

  // =====================================================
  // MAIN SEARCH
  // =====================================================

  const handleSearch = () => {
    if (!search.trim()) {
      return;
    }

    recommendGifts(search);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      handleSearch();
    }
  };

  // =====================================================
  // QUICK SEARCH
  // =====================================================

  const quickSearch = (keyword: string) => {
    setSearch(keyword);

    recommendGifts(keyword, "", "", "", "", "", []);
  };

  // =====================================================
  // INTEREST
  // =====================================================

  const toggleInterest = (interest: string) => {
    setInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : [...current, interest],
    );
  };

  // =====================================================
  // APPLY ADVANCED SEARCH
  // =====================================================

  const handleApplyFilter = () => {
    const keyword = [relationship, gender, age, occasion, budget, ...interests]
      .filter(Boolean)
      .join(", ");

    if (!keyword) {
      return;
    }

    setSearch(keyword);

    recommendGifts(
      keyword,
      relationship,
      gender,
      age,
      occasion,
      budget,
      interests,
    );
  };

  // =====================================================
  // FORMAT PRICE
  // =====================================================

  const formatPrice = (price: number | null, currency: string | null) => {
    if (price === null || price === undefined || price <= 0) {
      return "Liên hệ";
    }

    if (currency === "USD") {
      return `$${price.toLocaleString("en-US", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      })}`;
    }

    return `${Math.round(price).toLocaleString("vi-VN")} ₫`;
  };

  // =====================================================
  // PRODUCT SOURCE
  // =====================================================

  const getProductSource = (product: Product) => {
    const source = product.source || product.platform || "";

    if (!source) {
      return "";
    }

    return source;
  };

  // =====================================================
  // RENDER
  // =====================================================

  if (viewerShareCode) {
    return (
      <Suspense fallback={<div className="loading"><div className="spinner"></div></div>}>
        <MemoryBoxViewer
          shareCode={viewerShareCode}
          onClose={() => {
            setViewerShareCode(null);
            window.history.replaceState({}, "", window.location.pathname);
          }}
          onCreateNew={() => {
            setViewerShareCode(null);
            window.history.replaceState({}, "", window.location.pathname);
            setSelectedProductForBox(null);
            setMemoryBoxModalOpen(true);
          }}
        />
      </Suspense>
    );
  }

  if (viewMode === "admin" && user && user.role === "admin") {
    return (
      <Suspense fallback={<div className="loading"><div className="spinner"></div></div>}>
        <AdminDashboard
          user={user}
          token={token}
          apiUrl={API_URL}
          onBackToStore={() => setViewMode("store")}
        />
      </Suspense>
    );
  }

  return (
    <div className="app">
      {/* ================= HEADER ================= */}

      <header className="header">
        <div className="container header-container">
          <div className="logo">
            <div className="logo-icon">🎁</div>

            <div className="logo-text">
              <span>Gift</span>Finder
            </div>
          </div>

          <nav className="navbar">
            <a className="nav-link active" href="#">
              Trang chủ
            </a>

            <a className="nav-link" href="#results">
              Khám phá
            </a>

            <a className="nav-link" href="#features">
              Tính năng
            </a>
          </nav>

          <div className="header-actions">
            <div className="header-feature-pills">
              <button
                className="create-card-header-btn"
                onClick={() => setRemindersModalOpen(true)}
                title="Lưu ngày sinh nhật, kỷ niệm của người thân và nhận gợi ý quà 1 chạm"
              >
                📅 Nhắc lịch{" "}
                {upcomingRemindersCount > 0 ? (
                  <span className="nav-badge-new">{upcomingRemindersCount}</span>
                ) : null}
              </button>

              <button
                className="memory-box-header-btn"
                onClick={() => handleOpenMemoryBoxModal()}
                title="Tạo Hộp Quà Kỷ Niệm Ảo 3D, đếm ngược ngày kỷ niệm & xuất Story 9:16 có mã QR"
              >
                🎁 Hộp Kỷ Niệm <span className="nav-badge-new">MỚI</span>
              </button>

              <button
                className="create-card-header-btn"
                onClick={() => handleOpenCardModal()}
                title="Tạo thiệp chúc mừng với phông nền có sẵn & lời chúc AI"
              >
                💌 Tạo thiệp chúc
              </button>

              <button
                className="favorites-header-btn"
                onClick={() => {
                  if (!user) {
                    setAuthModalTab("login");
                    setAuthModalOpen(true);
                  } else {
                    setFavoritesModalOpen(true);
                  }
                }}
                title="Xem danh sách quà yêu thích đã lưu & gợi ý đòi quà người yêu"
              >
                ❤️ Quà đã lưu {user && favoriteNames.size > 0 ? `(${favoriteNames.size})` : ""}
              </button>
            </div>

            <div className="header-auth-actions-group">
              <button
                className="icon-button header-search-btn"
                onClick={() => {
                  document.getElementById("searchInput")?.focus();
                }}
                title="Tìm kiếm quà tặng"
              >
                🔍
              </button>

              {/* Nút vào trang Admin nếu là Admin */}
              {user && user.role === "admin" && (
                <button
                  className="admin-header-badge-btn"
                  onClick={() => setViewMode("admin")}
                  title="Vào trang quản trị hệ thống GiftAI"
                >
                  👑 Quản trị
                </button>
              )}

              {/* Menu người dùng hoặc nút Đăng nhập / Đăng ký */}
              {user ? (
                <div className="user-menu-wrapper">
                  <button
                    className="user-profile-btn"
                    onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  >
                    <div className="user-avatar-small">
                      {user.full_name ? user.full_name.charAt(0).toUpperCase() : "U"}
                    </div>
                    <span className="user-name-small">{user.full_name}</span>
                    <span style={{ fontSize: "10px", color: "#64748b" }}>▼</span>
                  </button>

                  {userDropdownOpen && (
                    <div className="user-menu-dropdown">
                      <div className="user-menu-info">
                        <div className="user-menu-name">{user.full_name}</div>
                        <div className="user-menu-email">{user.email}</div>
                        <span className={`user-menu-role ${user.role}`}>
                          {user.role === "admin" ? "👑 Quản trị viên" : "👤 Thành viên"}
                        </span>
                      </div>

                      <button
                        className="user-menu-item"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          setHistoryModalOpen(true);
                        }}
                      >
                        📜 Lịch sử gợi ý quà
                      </button>

                      <button
                        className="user-menu-item"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          setMyMemoryBoxesOpen(true);
                        }}
                      >
                        🎁 Hộp quà kỷ niệm của tôi
                      </button>

                      <button
                        className="user-menu-item"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          setFavoritesModalOpen(true);
                        }}
                      >
                        ❤️ Quà đã lưu
                      </button>

                      {user.role === "admin" && (
                        <button
                          className="user-menu-item admin-link"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            setViewMode("admin");
                          }}
                        >
                          👑 Trang Quản Trị
                        </button>
                      )}

                      <button
                        className="user-menu-item logout"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          handleLogout();
                        }}
                      >
                        🚪 Đăng xuất
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="auth-header-actions">
                  <button
                    className="auth-login-btn"
                    onClick={() => {
                      setAuthModalTab("login");
                      setAuthModalOpen(true);
                    }}
                  >
                    Đăng nhập
                  </button>
                  <button
                    className="auth-register-btn"
                    onClick={() => {
                      setAuthModalTab("register");
                      setAuthModalOpen(true);
                    }}
                  >
                    Đăng ký
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ================= HERO ================= */}

      <section className="hero">
        <div className="hero-background"></div>

        <div className="container hero-container">
          <div className="hero-content">
            <div className="hero-badge">✨ Tìm kiếm quà tặng thông minh</div>

            <h1>
              Tìm món quà
              <span> phù hợp nhất</span>
            </h1>

            <p className="hero-description">
              Mô tả người bạn muốn tặng, chúng tôi sẽ giúp bạn tìm những món quà
              phù hợp với sở thích, dịp tặng và ngân sách.
            </p>

            {/* ================= SEARCH ================= */}

            <div className="search-wrapper">
              <div className="search-box">
                <span className="search-icon">🔍</span>

                <input
                  id="searchInput"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ví dụ: Quà sinh nhật cho bạn gái thích mèo..."
                />

                {search && (
                  <button
                    className="clear-button"
                    onClick={() => {
                      setSearch("");
                    }}
                  >
                    ✕
                  </button>
                )}

                <button
                  className="search-button"
                  onClick={handleSearch}
                  disabled={loading}
                >
                  {loading ? "..." : "→"}
                </button>
              </div>
            </div>

            {/* ================= QUICK SEARCH ================= */}

            <div className="quick-search">
              <span className="quick-title">Tìm nhanh:</span>

              <button
                className="quick-chip"
                onClick={() => quickSearch("quà sinh nhật cho con gái nhỏ tuổi")}
              >
                🎀 Bé gái sinh nhật
              </button>

              <button
                className="quick-chip"
                onClick={() => quickSearch("quà sinh nhật cho con trai nhỏ tuổi dưới 300k")}
              >
                🚀 Bé trai dưới 300K
              </button>

              <button
                className="quick-chip"
                onClick={() => quickSearch("quà cho người lớn tuổi thích gaming")}
              >
                🎮 Người lớn tuổi mê Gaming
              </button>

              <button
                className="quick-chip"
                onClick={() => quickSearch("quà giáng sinh noel ý nghĩa")}
              >
                🎄 Giáng sinh
              </button>

              <button
                className="quick-chip"
                onClick={() => quickSearch("quà lễ phục sinh cho bé")}
              >
                🐣 Phục sinh
              </button>

              <button
                className="quick-chip"
                onClick={() => quickSearch("quà boy's day cho bạn trai")}
              >
                👦 Boy's Day
              </button>

              <button
                className="quick-chip"
                onClick={() => quickSearch("quà valentine lãng mạn dưới 500k")}
              >
                💝 Valentine
              </button>

              <button
                className="quick-chip"
                onClick={() => quickSearch("quà halloween độc lạ")}
              >
                🎃 Halloween
              </button>
            </div>

            {/* ================= GREETING CARD QUICK CTA ================= */}

            <div className="hero-cta-group">
              <button
                className="hero-card-cta-btn"
                onClick={() => handleOpenCardModal()}
              >
                💌 Tạo thiệp chúc mừng AI với phông nền có sẵn
              </button>
            </div>

            {/* ================= ADVANCED ================= */}

            <button
              className={`advanced-search ${advancedOpen ? "active" : ""}`}
              onClick={() => setAdvancedOpen(!advancedOpen)}
            >
              ⚙ Tìm kiếm nâng cao
              <span>{advancedOpen ? "⌃" : "⌄"}</span>
            </button>

            {advancedOpen && (
              <div className="advanced-panel">
                <div className="filter-grid">
                  {/* RELATIONSHIP */}

                  <div className="form-group">
                    <label>Quan hệ</label>

                    <select
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value)}
                    >
                      <option value="">Chọn quan hệ</option>

                      <option>Bố</option>

                      <option>Mẹ</option>

                      <option>Bạn gái</option>

                      <option>Bạn trai</option>

                      <option>Người yêu</option>

                      <option>Người yêu cũ (Ex)</option>

                      <option>Vợ</option>

                      <option>Chồng</option>

                      <option>Em trai</option>

                      <option>Em gái</option>

                      <option>Anh trai</option>

                      <option>Chị gái</option>

                      <option>Bạn thân / Bạn bè</option>

                      <option>Đồng nghiệp</option>

                      <option>Sếp / Quản lý</option>

                      <option>Thầy / Cô giáo</option>

                      <option>Con gái</option>

                      <option>Con trai</option>

                      <option>Con cái / Trẻ em</option>

                      <option>Ông / Bà</option>
                    </select>
                  </div>

                  {/* GENDER */}

                  <div className="form-group">
                    <label>Giới tính</label>

                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                    >
                      <option value="">Không xác định</option>

                      <option>Nam</option>

                      <option>Nữ</option>

                      <option>Khác</option>
                    </select>
                  </div>

                  {/* AGE */}

                  <div className="form-group">
                    <label>Độ tuổi</label>

                    <select
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                    >
                      <option value="">Chọn độ tuổi</option>

                      <option>Dưới 6 tuổi (Mầm non)</option>

                      <option>6 - 11 tuổi (Tiểu học)</option>

                      <option>12 - 17 tuổi (Học sinh / Teen)</option>

                      <option>18 - 25 tuổi</option>

                      <option>26 - 35 tuổi</option>

                      <option>36 - 50 tuổi (Trung niên)</option>

                      <option>Trên 50 tuổi (Người lớn tuổi)</option>
                    </select>
                  </div>

                  {/* OCCASION */}

                  <div className="form-group">
                    <label>Dịp tặng</label>

                    <select
                      value={occasion}
                      onChange={(e) => setOccasion(e.target.value)}
                    >
                      <option value="">Chọn dịp</option>

                      <option>Sinh nhật</option>

                      <option>Ngày Phụ nữ 20/10</option>

                      <option>Quốc tế Phụ nữ 8/3</option>

                      <option>Valentine 14/2</option>

                      <option>Valentine Trắng 14/3</option>

                      <option>Ngày của Mẹ (Mother's Day)</option>

                      <option>Ngày của Cha (Father's Day)</option>

                      <option>Kỷ niệm ngày yêu / ngày cưới</option>

                      <option>Ngày Nhà giáo 20/11</option>

                      <option>Giáng sinh</option>

                      <option>Phục sinh (Easter)</option>

                      <option>Halloween</option>

                      <option>Ngày của Con trai (Boy's Day 19/11)</option>

                      <option>Tốt nghiệp</option>

                      <option>Tân gia</option>

                      <option>Khai trương / Thăng chức</option>

                      <option>Quốc tế Thiếu nhi 1/6 & Trung Thu</option>

                      <option>Tết / Năm mới</option>

                      <option>Hòa giải / Chia tay văn minh / Chúc bình an</option>
                    </select>
                  </div>

                  {/* BUDGET */}

                  <div className="form-group">
                    <label>Ngân sách</label>

                    <select
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                    >
                      <option value="">Không giới hạn</option>

                      <option>Dưới 100.000đ</option>

                      <option>100.000đ - 300.000đ</option>

                      <option>300.000đ - 500.000đ</option>

                      <option>500.000đ - 1.000.000đ</option>

                      <option>Trên 1.000.000đ</option>
                    </select>
                  </div>
                </div>

                {/* INTEREST */}

                <div className="interest-section">
                  <label>Sở thích</label>

                  <div className="interest-list">
                    {[
                      "🎨 Vẽ & Hội họa",
                      "🧶 Đồ thủ công",
                      "🎵 Nghe nhạc",
                      "🍜 Ăn uống",
                      "🪴 Trồng cây",
                      "🐾 Thú cưng",
                      "🏕️ Cắm trại",
                      "🧘 Thiền & Spa",
                      "🎬 Xem phim & Anime",
                      "🧩 Board Game & Cờ",
                      "✍️ Bullet Journal",
                      "🔭 Khoa học & Thiên văn",
                      "🎣 Câu cá",
                      "🎮 Gaming",
                      "📚 Đọc sách",
                      "💄 Làm đẹp",
                      "👗 Thời trang",
                      "⚽ Thể thao",
                      "📷 Công nghệ",
                      "☕ Cafe & Trà",
                      "🍳 Nấu ăn",
                      "✈️ Du lịch",
                    ].map((interest) => (
                      <button
                        key={interest}
                        className={`interest-chip ${
                          interests.includes(interest) ? "active" : ""
                        }`}
                        onClick={() => toggleInterest(interest)}
                      >
                        {interest}
                      </button>
                    ))}
                  </div>
                </div>

                {/* APPLY & RESET */}

                <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
                  <button
                    className="apply-filter"
                    onClick={handleApplyFilter}
                    disabled={loading}
                  >
                    🔍 Tìm kiếm
                  </button>

                  {(relationship || gender || age || occasion || budget || interests.length > 0) && (
                    <button
                      type="button"
                      className="quick-chip"
                      onClick={handleResetFilters}
                      style={{ padding: "10px 18px", fontSize: "14px" }}
                    >
                      ✕ Xóa bộ lọc
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ================= RESULTS ================= */}

      {searched && (
        <section className="results" id="results">
          <div className="container">
            <div className="section-heading">
              <span className="section-label">AI RECOMMENDATION</span>

              <h2>Quà tặng được AI đề xuất</h2>

              <p>
                {loading
                  ? "Đang lọc quà tặng chuẩn đối tượng trong tích tắc..."
                  : refreshing
                    ? `Đã hiển thị gợi ý tức thì — AI đang tinh chỉnh lý do cho "${search}"...`
                    : products.length > 0
                      ? `${products.length} gợi ý nổi bật${totalMatched > products.length ? ` (trong ${totalMatched} món phù hợp)` : ""} cho "${search}"`
                      : "Không tìm thấy sản phẩm phù hợp."}
              </p>

              {!loading && products.length > 0 && (
                <div style={{ marginTop: "14px", display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                  {/* Thanh nút đổi gợi ý + tinh chỉnh nhanh 1 chạm */}
                  <div style={{ display: "flex", justifyContent: "center", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={handleShuffleGifts}
                      disabled={shuffling}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "9px 18px",
                        borderRadius: "999px",
                        border: "1.5px solid #ff4f70",
                        background: shuffling ? "#fff0f3" : "#ffffff",
                        color: "#e03150",
                        fontWeight: 600,
                        fontSize: "13px",
                        cursor: shuffling ? "wait" : "pointer",
                        boxShadow: "0 4px 12px rgba(255, 79, 112, 0.14)",
                      }}
                    >
                      <span>{shuffling ? "⏳" : "🔄"}</span>
                      <span>{shuffling ? "Đang đổi..." : "Đổi bộ gợi ý khác"}</span>
                    </button>

                    {(
                      [
                        { id: "cheaper", label: "💸 Rẻ hơn chút" },
                        { id: "premium", label: "✨ Sang trọng hơn" },
                        { id: "practical", label: "🛠️ Thiết thực hơn" },
                        { id: "giftbox", label: "🎁 Có hộp quà sẵn" },
                      ] as const
                    ).map((chip) => {
                      const active = refineMode === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => handleQuickRefine(chip.id)}
                          style={{
                            padding: "9px 14px",
                            borderRadius: "999px",
                            border: active ? "1.5px solid #ff4f70" : "1px solid #e2e8f0",
                            background: active ? "rgba(255, 79, 112, 0.12)" : "#ffffff",
                            color: active ? "#be123c" : "#334155",
                            fontWeight: active ? 700 : 500,
                            fontSize: "13px",
                            cursor: "pointer",
                          }}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Thanh sắp xếp nhanh */}
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", fontSize: "13px", color: "#64748b" }}>
                    <span>Sắp xếp:</span>
                    {(
                      [
                        { id: "relevance", label: "✨ Phù hợp nhất" },
                        { id: "price_asc", label: "💰 Giá thấp → cao" },
                        { id: "price_desc", label: "💎 Giá cao → thấp" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSortChange(opt.id)}
                        style={{
                          padding: "5px 12px",
                          borderRadius: "999px",
                          border: sortBy === opt.id ? "1px solid #0f172a" : "1px solid #e2e8f0",
                          background: sortBy === opt.id ? "#0f172a" : "#f8fafc",
                          color: sortBy === opt.id ? "#ffffff" : "#475569",
                          fontSize: "12px",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ================= AI SUMMARY ================= */}

            {!loading && !error && aiSummary && (
              <div
                className="advanced-panel"
                style={{
                  maxWidth: "850px",
                  margin: "30px auto 0",
                }}
              >
                <h3
                  style={{
                    marginTop: 0,
                  }}
                >
                  🤖 AI Recommendation
                </h3>

                <p
                  style={{
                    color: "#666",
                    lineHeight: 1.7,
                  }}
                >
                  {aiSummary}
                </p>

                {/* ATOMIC ITEMS */}
                {aiItems.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "12px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "#e03131",
                      }}
                    >
                      🎯 Món đồ tìm kiếm:
                    </span>

                    {aiItems.map((item, index) => (
                      <span
                        key={index}
                        className="quick-chip"
                        style={{
                          background: "rgba(255, 79, 112, 0.1)",
                          color: "#ff4f70",
                          borderColor: "rgba(255, 79, 112, 0.3)",
                          fontWeight: 500,
                        }}
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}

                {/* KEYWORDS */}
                {aiKeywords.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "#666",
                      }}
                    >
                      ✨ Đặc điểm:
                    </span>

                    {aiKeywords.map((keyword, index) => (
                      <span key={index} className="quick-chip">
                        {keyword}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ================= LOADING ================= */}

            {loading && (
              <div className="loading">
                <div className="spinner"></div>

                <p>AI đang phân tích và tìm sản phẩm...</p>

                <small>Đang tìm kiếm trên các sàn thương mại điện tử</small>
              </div>
            )}

            {/* ================= REFRESHING ================= */}

            {refreshing && !loading && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "12px",
                  margin: "24px auto",
                  padding: "12px 24px",
                  maxWidth: "750px",
                  borderRadius: "12px",
                  background:
                    "linear-gradient(135deg, rgba(255, 79, 112, 0.08), rgba(255, 154, 60, 0.08))",
                  border: "1px solid rgba(255, 79, 112, 0.3)",
                  color: "#d6336c",
                  fontSize: "14px",
                  fontWeight: 500,
                  boxShadow: "0 2px 10px rgba(255, 79, 112, 0.06)",
                }}
              >
                <div
                  className="spinner"
                  style={{
                    width: "18px",
                    height: "18px",
                    borderWidth: "2px",
                    borderColor: "rgba(214, 51, 108, 0.2)",
                    borderTopColor: "#d6336c",
                    margin: 0,
                  }}
                ></div>
                <span>
                  ⚡ Đã có gợi ý tức thì! AI đang tinh chỉnh điểm số và viết lý
                  do gợi ý riêng cho yêu cầu của bạn...
                </span>
              </div>
            )}

            {/* ================= ERROR ================= */}

            {error && <div className="error-box">⚠️ {error}</div>}

            {/* ================= GUEST NOTICE BANNER ================= */}

            {!loading && !user && products.length > 0 && (
              <div className="guest-search-banner">
                <div className="guest-banner-left">
                  <span className="guest-banner-icon">💡</span>
                  <div className="guest-banner-text">
                    Bạn đang tìm kiếm dưới dạng <strong>Khách vãng lai</strong>. Hãy{" "}
                    <strong>Đăng nhập</strong> hoặc <strong>Đăng ký</strong> để tự động
                    lưu lại các gợi ý quà tặng này vào tài khoản của bạn!
                  </div>
                </div>
                <button
                  className="guest-banner-login-btn"
                  onClick={() => {
                    setAuthModalTab("login");
                    setAuthModalOpen(true);
                  }}
                >
                  Đăng nhập để lưu
                </button>
              </div>
            )}

            {/* ================= GREETING CARD PROMO BANNER ================= */}

            {!loading && !error && products.length > 0 && (
              <div className="card-banner-promo">
                <div className="card-banner-content">
                  <div className="card-banner-icon">💌</div>
                  <div className="card-banner-text">
                    <h4>Tạo thiệp chúc mừng ý nghĩa cùng món quà</h4>
                    <p>
                      AI viết lời chúc cảm xúc phù hợp với người nhận & món quà, nhiều phông nền có sẵn, tùy chỉnh tự do và tải ảnh HD miễn phí!
                    </p>
                  </div>
                </div>
                <button
                  className="card-banner-btn"
                  onClick={() => handleOpenCardModal()}
                >
                  Tạo thiệp chúc ngay →
                </button>
              </div>
            )}

            {/* ================= PRODUCTS ================= */}

            {!loading && !error && products.length > 0 && (
              <div className="product-grid">
                {products.map((product) => (
                  <div className="product-card" key={product.id}>
                    {/* IMAGE */}

                    <div className="product-image" style={{ position: "relative" }}>
                      {/* NÚT LƯU QUÀ YÊU THÍCH */}
                      <button
                        className={`product-card-fav-btn ${
                          favoriteNames.has(product.name) ? "favorited" : ""
                        }`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(product);
                        }}
                        title={
                          favoriteNames.has(product.name)
                            ? "Bỏ lưu quà này"
                            : "Lưu vào quà yêu thích"
                        }
                      >
                        {favoriteNames.has(product.name) ? "❤️" : "🤍"}
                      </button>

                      {product.image && !product.image.startsWith("data:") ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(event) => {
                            const target = event.currentTarget;
                            // Thử tải qua proxy nếu ảnh gốc bị chặn hotlink
                            if (
                              !target.dataset.proxied &&
                              product.image &&
                              product.image.startsWith("http")
                            ) {
                              target.dataset.proxied = "true";
                              target.src = `${API_URL}/api/image-proxy?url=${encodeURIComponent(product.image)}`;
                            } else {
                              target.style.display = "none";
                              const parent = target.parentElement;
                              if (parent && !parent.querySelector(".no-image")) {
                                const placeholder = document.createElement("div");
                                placeholder.className = "no-image";
                                placeholder.innerHTML = "🎁";
                                parent.appendChild(placeholder);
                              }
                            }
                          }}
                        />
                      ) : (
                        <div className="no-image">🎁</div>
                      )}
                    </div>

                    {/* INFO */}

                    <div className="product-info">
                      {/* SOURCE */}

                      {getProductSource(product) && (
                        <div
                          style={{
                            fontSize: "12px",
                            color: "#888",
                            marginBottom: "7px",
                          }}
                        >
                          🛒 {getProductSource(product)}
                        </div>
                      )}

                      <h3>{product.name}</h3>

                      {/* AI SCORE */}

                      {typeof product.score === "number" && (
                        <div
                          style={{
                            marginBottom: "10px",
                            fontSize: "14px",
                            fontWeight: 700,
                            color: "#ff4f70",
                          }}
                        >
                          🤖 AI Score: {product.score}
                          /100
                        </div>
                      )}

                      {/* PRICE */}

                      <div className="product-price">
                        {formatPrice(product.price, product.currency)}
                      </div>

                      {/* CATEGORY */}

                      {product.category && (
                        <div
                          style={{
                            fontSize: "12px",
                            color: "#888",
                            marginBottom: "8px",
                          }}
                        >
                          📦 {product.category}
                        </div>
                      )}

                      {/* AI REASON */}

                      {product.reason && (
                        <p
                          style={{
                            color: "#777",
                            fontSize: "13px",
                            lineHeight: 1.5,
                            margin: "0 0 15px",
                          }}
                        >
                          💡 {product.reason}
                        </p>
                      )}

                      {/* PRODUCT ACTIONS */}

                      <div className="product-actions-group">
                        {product.url && (
                          <a
                            href={product.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="product-button"
                            onClick={() => trackProductClick(product.name)}
                          >
                            Xem sản phẩm →
                          </a>
                        )}

                        <button
                          className="card-gift-action-btn"
                          onClick={() => handleOpenCardModal(product)}
                          title="Tạo thiệp chúc mừng đính kèm món quà này"
                        >
                          💌 Tạo thiệp cùng món quà này
                        </button>

                        <button
                          className="card-memory-box-btn"
                          onClick={() => handleOpenMemoryBoxModal(product)}
                          title="Đóng gói món quà này vào Hộp Quà Kỷ Niệm Ảo 3D & chia sẻ MXH"
                        >
                          🎁 Đóng gói Hộp Kỷ Niệm (Mới)
                        </button>

                        {/* Nút So sánh bằng AI + Không hợp (Feedback Loop) */}
                        <div style={{ display: "flex", gap: "8px", marginTop: "2px" }}>
                          <button
                            type="button"
                            onClick={() => toggleCompareProduct(product)}
                            style={{
                              flex: 1,
                              padding: "8px 10px",
                              borderRadius: "10px",
                              border: compareProducts.some((p) => String(p.id) === String(product.id))
                                ? "1.5px solid #2563eb"
                                : "1px solid #e2e8f0",
                              background: compareProducts.some((p) => String(p.id) === String(product.id))
                                ? "#eff6ff"
                                : "#f8fafc",
                              color: compareProducts.some((p) => String(p.id) === String(product.id))
                                ? "#1d4ed8"
                                : "#475569",
                              fontSize: "12px",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            {compareProducts.some((p) => String(p.id) === String(product.id))
                              ? "✓ Đã chọn so sánh"
                              : "⚖️ So sánh"}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDislikeProduct(product.id)}
                            title="Ẩn món quà này và tránh gợi ý lại"
                            style={{
                              padding: "8px 12px",
                              borderRadius: "10px",
                              border: "1px solid #e2e8f0",
                              background: "#f8fafc",
                              color: "#64748b",
                              fontSize: "12px",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            👎 Không hợp
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ================= EMPTY ================= */}

            {!loading && !error && products.length === 0 && (
              <div className="empty-result">
                Không tìm thấy sản phẩm phù hợp.
                <br />
                <small
                  style={{
                    display: "block",
                    marginTop: "8px",
                    color: "#888",
                  }}
                >
                  Hãy thử mô tả cụ thể hơn hoặc thay đổi bộ lọc.
                </small>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ================= FEATURES ================= */}

      <section className="features" id="features">
        <div className="container">
          <div className="section-heading">
            <span className="section-label">GIFT FINDER</span>

            <h2>Tìm kiếm dễ dàng hơn</h2>

            <p>
              Chỉ cần cho chúng tôi biết một chút thông tin, việc tìm quà sẽ trở
              nên đơn giản hơn.
            </p>
          </div>

          <div className="feature-grid">
            <div className="feature-card">
              <div className="feature-icon">🔍</div>

              <h3>Tìm kiếm tự nhiên</h3>

              <p>Mô tả món quà bạn đang tìm bằng ngôn ngữ tự nhiên.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">⚙</div>

              <h3>Bộ lọc linh hoạt</h3>

              <p>Lọc theo sở thích, dịp, độ tuổi và ngân sách.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">🤖</div>

              <h3>AI Recommendation</h3>

              <p>
                AI phân tích nhu cầu và đề xuất những món quà phù hợp nhất từ
                nhiều nguồn sản phẩm.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= FOOTER ================= */}

      <footer className="footer">
        <div className="container footer-container">
          <div className="footer-brand">
            <div className="logo">
              <div className="logo-icon">🎁</div>

              <div className="logo-text">
                <span>Gift</span>Finder
              </div>
            </div>

            <p>Tìm món quà phù hợp cho những người bạn yêu thương.</p>
          </div>

          <div className="footer-copy">© 2026 GiftFinder</div>
        </div>
      </footer>

      {/* ================= FLOATING COMPARE BAR ================= */}

      {compareProducts.length > 0 && (
        <div
          style={{
            position: "fixed",
            bottom: "18px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 9000,
            background: "#0f172a",
            color: "#ffffff",
            padding: "10px 18px",
            borderRadius: "999px",
            boxShadow: "0 14px 36px rgba(15, 23, 42, 0.35)",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            maxWidth: "94vw",
            flexWrap: "wrap",
            justifyContent: "center",
          }}
        >
          <span style={{ fontSize: "13px", fontWeight: 600 }}>
            ⚖️ Đã chọn {compareProducts.length}/3 món quà
          </span>
          <button
            type="button"
            disabled={compareProducts.length < 2}
            onClick={() => setCompareModalOpen(true)}
            style={{
              background: compareProducts.length >= 2 ? "linear-gradient(135deg, #ff4f70, #ff7a59)" : "#475569",
              color: "#fff",
              border: "none",
              borderRadius: "999px",
              padding: "7px 16px",
              fontSize: "13px",
              fontWeight: 700,
              cursor: compareProducts.length >= 2 ? "pointer" : "not-allowed",
            }}
          >
            {compareProducts.length >= 2 ? "So sánh bằng AI ngay →" : "Chọn thêm 1 món nữa"}
          </button>
          <button
            type="button"
            onClick={() => setCompareProducts([])}
            style={{
              background: "transparent",
              color: "#cbd5e1",
              border: "none",
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            ✕ Bỏ chọn
          </button>
        </div>
      )}

      {/* ================= LAZY MODALS (CHỈ TẢI KHI MỞ) ================= */}

      <Suspense fallback={null}>
        {cardModalOpen && (
          <GreetingCardModal
            isOpen={cardModalOpen}
            onClose={() => setCardModalOpen(false)}
            initialContext={cardContext}
          />
        )}

        {authModalOpen && (
          <AuthModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            initialTab={authModalTab}
            onAuthSuccess={handleAuthSuccess}
            apiUrl={API_URL}
          />
        )}

        {historyModalOpen && (
          <UserHistoryModal
            isOpen={historyModalOpen}
            onClose={() => setHistoryModalOpen(false)}
            token={token}
            apiUrl={API_URL}
            onRerunSearch={handleRerunSearch}
          />
        )}

        {favoritesModalOpen && (
          <UserFavoritesModal
            isOpen={favoritesModalOpen}
            onClose={() => setFavoritesModalOpen(false)}
            token={token}
            apiUrl={API_URL}
          />
        )}

        {memoryBoxModalOpen && (
          <MemoryBoxModal
            isOpen={memoryBoxModalOpen}
            onClose={() => setMemoryBoxModalOpen(false)}
            initialProduct={selectedProductForBox}
            initialOccasion={occasion}
            initialRelationship={relationship}
            token={token}
            onOpenViewer={(code) => {
              setMemoryBoxModalOpen(false);
              setViewerShareCode(code);
            }}
          />
        )}

        {myMemoryBoxesOpen && (
          <MyMemoryBoxesModal
            isOpen={myMemoryBoxesOpen}
            onClose={() => setMyMemoryBoxesOpen(false)}
            token={token}
            onOpenViewer={(code) => {
              setMyMemoryBoxesOpen(false);
              setViewerShareCode(code);
            }}
            onCreateNew={() => {
              setSelectedProductForBox(null);
              setMemoryBoxModalOpen(true);
            }}
          />
        )}

        {compareModalOpen && (
          <GiftCompareModal
            isOpen={compareModalOpen}
            onClose={() => setCompareModalOpen(false)}
            products={compareProducts}
            context={{
              description: search,
              relationship,
              gender,
              age,
              occasion,
              budget,
            }}
            onRemoveProduct={(id) =>
              setCompareProducts((prev) => prev.filter((p) => String(p.id) !== String(id)))
            }
            onTrackClick={trackProductClick}
          />
        )}

        {remindersModalOpen && (
          <RemindersModal
            isOpen={remindersModalOpen}
            onClose={() => setRemindersModalOpen(false)}
            token={token}
            reminders={reminders}
            onRemindersChange={setReminders}
            onFindGiftForReminder={handleFindGiftForReminder}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
