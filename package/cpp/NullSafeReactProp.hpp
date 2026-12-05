#pragma once

#include <NitroModules/RawPropsCompat.hpp>
#include <NitroModules/ReactProp.hpp>

#include <optional>
#include <type_traits>
#include <utility>

namespace margelo::nitro::nitromaps {

namespace detail {
  template <typename T>
  struct IsOptional : std::false_type {};
  template <typename T>
  struct IsOptional<std::optional<T>> : std::true_type {};
} // namespace detail

// Reads a view prop as `nitro::ReactProp<T>::fromRawValue` does, except that a
// `null` clears an optional prop.
//
// React sends `null` for a prop removed from a mounted view. Nitro up to 0.37.2
// converts that `null` as if it were a value and throws ("Value is null,
// expected an Object"), which fails the whole commit (#119). Nitro fixed this
// in margelo/nitro#1515; once the `react-native-nitro-modules` peer floor is a
// release that contains it, delete this file and its entry in
// `scripts/patch-nitrogen-generated.mjs`. On a Nitro that already has the fix,
// this does what Nitro itself would do.
template <typename T>
struct NullSafeReactProp final {
  static ReactProp<T> fromRawValue(const char* viewName, const char* propName, const facebook::react::RawProps& rawProps,
                                   const ReactProp<T>& previousProp) {
    if constexpr (detail::IsOptional<T>::value) {
      const facebook::react::RawValue* rawValue = RawPropsCompat::at(rawProps, propName);
      if (rawValue == nullptr) {
        // Not in this update, so unchanged - as `ReactProp` itself decides.
        // Returning here also spares `ReactProp` a second lookup of the same
        // key, which `RawPropsParser` serves by walking every key it knows.
        return previousProp;
      }
      auto [runtime, value] = static_cast<std::pair<facebook::jsi::Runtime*, facebook::jsi::Value>>(*rawValue);
      if (value.isNull()) {
        if (!previousProp.get().has_value()) {
          // Never set, or already cleared: nothing changes, so the native
          // setter does not run again.
          return previousProp;
        }
        JSICacheReference cache = JSICache::getOrCreateCache(*runtime);
        return ReactProp<T>(T(std::nullopt), cache.makeShared(facebook::jsi::Value::undefined()));
      }
    }
    return ReactProp<T>::fromRawValue(viewName, propName, rawProps, previousProp);
  }
};

} // namespace margelo::nitro::nitromaps
