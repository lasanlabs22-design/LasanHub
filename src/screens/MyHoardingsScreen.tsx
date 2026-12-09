import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../theme/colors";
import { fonts, size, TIGHT_SCALE } from "../theme/typography";
import { fetchMyHoardings, VendorHoarding } from "../api/client";
import { HOARDING_STATUS, rupees, sizeLabel } from "../lib/hoardings";
import ScreenHeader from "../components/ScreenHeader";
import EmptyState from "../components/EmptyState";
import Button from "../components/Button";
import type { RootNavigation } from "../navigation/types";

/** Every site this vendor has listed, and where each one is in review */
export default function MyHoardingsScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<RootNavigation>();

  const [hoardings, setHoardings] = useState<VendorHoarding[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setHoardings(await fetchMyHoardings());
      setError("");
    } catch (err: any) {
      setError(err?.message || "Could not load your hoardings.");
    }
  }, []);

  // Back from the form — show what they just saved
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const add = () => navigation.navigate("HoardingForm", {});

  const live = hoardings?.filter((x) => x.status === "live").length ?? 0;
  const inReview = hoardings?.filter((x) => x.status === "pending").length ?? 0;

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScreenHeader
        title="My hoardings"
        subtitle={
          hoardings?.length
            ? `${live} live · ${inReview} in review`
            : undefined
        }
        onBack={() => navigation.goBack()}
        right={
          // Always reachable — even when the list couldn't load
          hoardings?.length || error ? (
            <TouchableOpacity
              style={styles.addBtn}
              onPress={add}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Add a hoarding"
            >
              <MaterialCommunityIcons name="plus" size={22} color={colors.white} />
            </TouchableOpacity>
          ) : undefined
        }
      />

      {hoardings === null && !error ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={hoardings || []}
          keyExtractor={(x) => x.id}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: 30 + insets.bottom },
            !hoardings?.length && { flexGrow: 1 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListHeaderComponent={
            hoardings?.length ? (
              <Text style={styles.intro}>
                Our team checks every site before it shows on Lasan Mart. Tap
                one to edit it.
              </Text>
            ) : null
          }
          ListEmptyComponent={
            error ? (
              <EmptyState
                icon="cloud-off-outline"
                title="Couldn't load"
                text={error}
                fill
              >
                <Button
                  label="Try again"
                  variant="outline"
                  onPress={load}
                  style={{ marginTop: 20, alignSelf: "stretch" }}
                />
                <Button
                  label="Add a hoarding"
                  onPress={add}
                  style={{ marginTop: 10, alignSelf: "stretch" }}
                />
              </EmptyState>
            ) : (
              <EmptyState
                icon="billboard"
                title="List your first hoarding"
                text="Add photos, size, location and price. Once our team approves it, businesses on Lasan Mart can find and book it."
                fill
              >
                <Button
                  label="Add a hoarding"
                  onPress={add}
                  style={{ marginTop: 22, alignSelf: "stretch" }}
                />
              </EmptyState>
            )
          }
          renderItem={({ item }) => (
            <HoardingRow
              hoarding={item}
              onPress={() =>
                navigation.navigate("HoardingForm", { hoarding: item })
              }
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

function HoardingRow({
  hoarding: h,
  onPress,
}: {
  hoarding: VendorHoarding;
  onPress: () => void;
}) {
  const status = HOARDING_STATUS[h.status] || HOARDING_STATUS.pending;
  const dims = sizeLabel(h);

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.88}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${h.title}, ${status.label}`}
    >
      {h.photos[0] ? (
        <Image
          source={{ uri: h.photos[0] }}
          style={styles.cover}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.cover, styles.coverEmpty]}>
          <MaterialCommunityIcons
            name="billboard"
            size={30}
            color={colors.textLight}
          />
        </View>
      )}

      <View style={[styles.statusPill]}>
        <View style={[styles.dot, { backgroundColor: status.color }]} />
        <Text
          style={[styles.statusText, { color: status.text }]}
          maxFontSizeMultiplier={TIGHT_SCALE}
        >
          {status.label}
        </Text>
      </View>

      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {h.title}
        </Text>
        <View style={styles.metaRow}>
          <MaterialCommunityIcons
            name="map-marker-outline"
            size={14}
            color={colors.textLight}
          />
          <Text style={styles.meta} numberOfLines={1}>
            {h.area}, {h.city}
          </Text>
        </View>

        <View style={styles.factRow}>
          <Text style={styles.fact}>{h.media_type}</Text>
          {!!dims && <Text style={styles.fact}>{dims}</Text>}
          {h.availability === "booked" && (
            <Text style={styles.fact}>Booked</Text>
          )}
          <Text style={styles.price}>
            {rupees(h.price_per_month)}
            <Text style={styles.perMonth}>/month</Text>
          </Text>
        </View>

        {h.status === "rejected" && !!h.review_note && (
          <View style={styles.noteBox}>
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={15}
              color={colors.danger}
            />
            <Text style={styles.noteText}>{h.review_note}</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  list: { padding: 20, gap: 16 },

  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },

  intro: {
    fontFamily: fonts.regular,
    fontSize: size.sm,
    lineHeight: 18,
    color: colors.textMid,
  },

  card: {
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  cover: { width: "100%", aspectRatio: 16 / 9 },
  coverEmpty: {
    backgroundColor: colors.surface,
    justifyContent: "center",
    alignItems: "center",
  },

  statusPill: {
    position: "absolute",
    top: 10,
    left: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontFamily: fonts.semibold, fontSize: size.xxs },

  body: { padding: 14 },
  title: {
    fontFamily: fonts.semibold,
    fontSize: size.lg,
    color: colors.textDark,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  meta: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: size.sm,
    color: colors.textMid,
  },
  factRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
  },
  fact: {
    fontFamily: fonts.medium,
    fontSize: size.xs,
    color: colors.textMid,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: "hidden",
  },
  price: {
    marginLeft: "auto",
    fontFamily: fonts.bold,
    fontSize: size.base,
    color: colors.textDark,
  },
  perMonth: {
    fontFamily: fonts.regular,
    fontSize: size.xs,
    color: colors.textLight,
  },
  noteBox: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: "#FDECEA",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  noteText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: size.sm,
    lineHeight: 18,
    color: colors.textDark,
  },
});
