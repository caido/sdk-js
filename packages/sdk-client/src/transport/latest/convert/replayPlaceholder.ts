import type {
  ReplayPlaceholderFullFragment,
  ReplayPlaceholderInput,
  ReplayPreprocessorFullFragment,
  ReplayPreprocessorInput,
} from "@/graphql/index.js";
import type { ReplayPlaceholder, ReplayPreprocessor } from "@/types/index.js";
import { isPresent } from "@/utils/optional.js";

export const mapToReplayPlaceholder = (
  node: ReplayPlaceholderFullFragment,
): ReplayPlaceholder => {
  return {
    inputRange: { start: node.inputRange.start, end: node.inputRange.end },
    outputRange: { start: node.outputRange.start, end: node.outputRange.end },
    preprocessors: node.preprocessors.flatMap((preprocessor) => {
      const mapped = mapToReplayPreprocessor(preprocessor);
      return isPresent(mapped) ? [mapped] : [];
    }),
  };
};

const mapToReplayPreprocessor = (
  node: ReplayPreprocessorFullFragment,
): ReplayPreprocessor | undefined => {
  const options = node.options;
  switch (options.__typename) {
    case "ReplayPrefixPreprocessor":
      return { kind: "prefix", value: options.value };
    case "ReplaySuffixPreprocessor":
      return { kind: "suffix", value: options.value };
    case "ReplayUrlEncodePreprocessor":
      return {
        kind: "urlEncode",
        nonAscii: options.nonAscii,
        charset: options.charset ?? undefined,
      };
    case "ReplayWorkflowPreprocessor":
      return { kind: "workflow", workflowId: options.id };
    case "ReplayEnvironmentPreprocessor":
      return { kind: "environment", variableName: options.variableName };
    default:
      return undefined;
  }
};

export const toReplayPlaceholderInput = (
  placeholder: ReplayPlaceholder,
): ReplayPlaceholderInput => {
  return {
    inputRange: placeholder.inputRange,
    outputRange: placeholder.outputRange,
    preprocessors: (placeholder.preprocessors ?? []).map(
      toReplayPreprocessorInput,
    ),
  };
};

const toReplayPreprocessorInput = (
  preprocessor: ReplayPreprocessor,
): ReplayPreprocessorInput => {
  switch (preprocessor.kind) {
    case "prefix":
      return { options: { prefix: { value: preprocessor.value } } };
    case "suffix":
      return { options: { suffix: { value: preprocessor.value } } };
    case "urlEncode":
      return {
        options: {
          urlEncode: {
            nonAscii: preprocessor.nonAscii,
            charset: preprocessor.charset,
          },
        },
      };
    case "workflow":
      return { options: { workflow: { id: preprocessor.workflowId } } };
    case "environment":
      return {
        options: { environment: { variableName: preprocessor.variableName } },
      };
  }
};
