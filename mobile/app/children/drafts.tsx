// mobile/app/children/drafts.tsx
/**
 * Registration Drafts — Father saves a partial child registration and returns
 * here when the child's photo is ready. No draft can be submitted without a photo.
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Clock, FileEdit, Trash2, UserPlus } from "lucide-react-native";

import { draftStorage, RegistrationDraft } from "../../src/lib/cache";
import { useAuth } from "../../src/lib/auth-context";
import { THEME } from "../../src/constants/theme";

function formatRelativeDate(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins} ደቂቃ በፊት`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ሰዓት በፊት`;
  const days = Math.floor(hrs / 24);
  return `${days} ቀን በፊት`;
}

export default function DraftsScreen() {
  const router = useRouter();
  const { uid } = useAuth();
  const [drafts, setDrafts] = useState<RegistrationDraft[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDrafts = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    try {
      const list = await draftStorage.listDrafts(uid);
      setDrafts(list);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    void loadDrafts();
  }, [loadDrafts]);

  const handleOpen = (draft: RegistrationDraft) => {
    router.push({
      pathname: "/children/register",
      params: { draftId: draft.draftId },
    } as any);
  };

  const handleDelete = (draft: RegistrationDraft) => {
    Alert.alert(
      "ረቂቅ ይሰረዝ?",
      `"${draft.data.secularName || "ያልተሰየመ ልጅ"}" የሚለው ረቂቅ ምዝገባ ይሰረዛል። ይህ ቀዶ ሊቀለበስ አይችልም።`,
      [
        { text: "አይ", style: "cancel" },
        {
          text: "ሰርዝ",
          style: "destructive",
          onPress: async () => {
            await draftStorage.deleteDraft(draft.draftId);
            setDrafts((prev) => prev.filter((d) => d.draftId !== draft.draftId));
          },
        },
      ]
    );
  };

  const handleNew = () => {
    router.push("/children/register" as any);
  };

  return (
    <View style={styles.screen}>
      {/* Nav */}
      <View style={styles.navBar}>
        <TouchableOpacity
          style={styles.navBack}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <ArrowLeft color={THEME.colors.sacredCrimson} size={20} />
          <Text style={styles.navBackText}>ተመለስ</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>ያልተጠናቀቁ ምዝገባዎች</Text>
        <View style={{ width: 60 }} />
      </View>

      {/* Explanation banner */}
      <View style={styles.banner}>
        <Clock color={THEME.colors.sacredAmber} size={16} />
        <Text style={styles.bannerText}>
          ፎቶ ሳይኖር የተቀመጡ ምዝገባዎች። ፎቶ ሲሟላ ምዝገባ ያጠናቅቁ።
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={THEME.colors.sacredCrimson} />
        </View>
      ) : drafts.length === 0 ? (
        <View style={styles.center}>
          <FileEdit color={THEME.colors.inkSubtle} size={48} />
          <Text style={styles.emptyTitle}>ምንም ረቂቅ የለም</Text>
          <Text style={styles.emptySubtitle}>
            አዲስ ምዝገባ ሲጀምሩ ፎቶ ሳይኖር "ረቂቅ አስቀምጥ" ቢሉ ይህ ቦታ ይሞላል።
          </Text>
          <TouchableOpacity style={styles.newBtn} onPress={handleNew} activeOpacity={0.8}>
            <UserPlus color="#FFFFFF" size={18} />
            <Text style={styles.newBtnText}>አዲስ ምዝገባ ጀምር</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={drafts}
          keyExtractor={(item) => item.draftId}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => handleOpen(item)}
              activeOpacity={0.85}
            >
              <View style={styles.cardLeft}>
                <View style={styles.initialsCircle}>
                  <Text style={styles.initials}>
                    {(item.data.secularName || "?").trim().charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardName} numberOfLines={1}>
                    {item.data.secularName || "ያልተሰየመ ልጅ"}
                  </Text>
                  {!!item.data.christianName && (
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {item.data.christianName}
                    </Text>
                  )}
                  {!!item.data.university && (
                    <Text style={styles.cardDetail} numberOfLines={1}>
                      {item.data.university}
                      {item.data.department ? ` · ${item.data.department}` : ""}
                    </Text>
                  )}
                  <View style={styles.cardMeta}>
                    <Clock color={THEME.colors.inkSubtle} size={11} />
                    <Text style={styles.cardTime}>
                      {formatRelativeDate(item.updatedAt)}
                    </Text>
                    <View style={styles.photoBadge}>
                      <Text style={styles.photoBadgeText}>ፎቶ ያስፈልጋል</Text>
                    </View>
                  </View>
                </View>
              </View>
              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={styles.openBtn}
                  onPress={() => handleOpen(item)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.openBtnText}>ቀጥል</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDelete(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Trash2 color={THEME.colors.error} size={16} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          )}
          ListFooterComponent={() => (
            <TouchableOpacity style={styles.addMoreBtn} onPress={handleNew} activeOpacity={0.8}>
              <UserPlus color={THEME.colors.sacredCrimson} size={16} />
              <Text style={styles.addMoreText}>አዲስ ምዝገባ ጀምር</Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: THEME.colors.sanctuaryBg },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 12,
    backgroundColor: THEME.colors.navigationBg,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.sacredCrimsonBorder,
  },
  navBack: { flexDirection: "row", alignItems: "center", gap: 4 },
  navBackText: { color: THEME.colors.sacredCrimson, fontSize: 14, fontWeight: "700" },
  navTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: THEME.colors.inkPrimary,
    letterSpacing: -0.3,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.amberLight,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: THEME.radii.md,
    borderWidth: 1,
    borderColor: THEME.colors.amberBorder,
  },
  bannerText: {
    flex: 1,
    fontSize: 12,
    color: THEME.colors.inkSecondary,
    lineHeight: 17,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: THEME.colors.inkPrimary,
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 13,
    color: THEME.colors.inkMuted,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.sacredCrimson,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: THEME.radii.lg,
    marginTop: 24,
  },
  newBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32 },
  separator: { height: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.colors.sacredCrimsonBorder,
    ...THEME.shadows.card,
  },
  cardLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  initialsCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: THEME.colors.sacredCrimsonLight,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: THEME.colors.sacredCrimsonBorder,
  },
  initials: { fontSize: 20, fontWeight: "900", color: THEME.colors.sacredCrimson },
  cardInfo: { flex: 1 },
  cardName: { fontSize: 15, fontWeight: "800", color: THEME.colors.inkPrimary },
  cardSub: { fontSize: 12, color: THEME.colors.sacredAmber, fontWeight: "700", marginTop: 2 },
  cardDetail: { fontSize: 11, color: THEME.colors.inkMuted, marginTop: 2 },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 5 },
  cardTime: { fontSize: 11, color: THEME.colors.inkSubtle },
  photoBadge: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 4,
  },
  photoBadgeText: { fontSize: 10, fontWeight: "700", color: "#92400E" },
  cardActions: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: 8 },
  openBtn: {
    backgroundColor: THEME.colors.sacredCrimson,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: THEME.radii.md,
  },
  openBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  addMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: THEME.radii.lg,
    borderWidth: 1.5,
    borderColor: THEME.colors.sacredCrimsonBorder,
    borderStyle: "dashed",
  },
  addMoreText: { color: THEME.colors.sacredCrimson, fontWeight: "800", fontSize: 14 },
});
