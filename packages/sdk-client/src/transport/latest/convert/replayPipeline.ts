import type {
  PipelineStrategyFullFragment,
  PipelineStrategyInput,
} from "@/graphql/index.js";
import {
  PipelineStrategy,
  type PipelineStrategyOptions,
} from "@/types/index.js";

export const mapToPipelineStrategy = (
  node: PipelineStrategyFullFragment,
): PipelineStrategyOptions | undefined => {
  switch (node.__typename) {
    case "PipelineStrategySequential":
      return {
        kind: PipelineStrategy.Sequential,
        abortOnFailure: node.abortOnFailure,
      };
    case "PipelineStrategyLastByteSynchronization":
      return {
        kind: PipelineStrategy.LastByteSynchronization,
        failureBehavior: node.failureBehavior,
      };
    case "PipelineStrategySinglePacketAttack":
      return {
        kind: PipelineStrategy.SinglePacketAttack,
        convertToHttp2: node.convertToHttp2,
        failureBehavior: node.failureBehavior,
      };
    default:
      return undefined;
  }
};

export const toPipelineStrategyInput = (
  strategy: PipelineStrategyOptions,
): PipelineStrategyInput => {
  switch (strategy.kind) {
    case PipelineStrategy.Sequential:
      return { sequential: { abortOnFailure: strategy.abortOnFailure } };
    case PipelineStrategy.LastByteSynchronization:
      return {
        lastByteSynchronization: { failureBehavior: strategy.failureBehavior },
      };
    case PipelineStrategy.SinglePacketAttack:
      return {
        singlePacketAttack: {
          convertToHttp2: strategy.convertToHttp2,
          failureBehavior: strategy.failureBehavior,
        },
      };
  }
};
