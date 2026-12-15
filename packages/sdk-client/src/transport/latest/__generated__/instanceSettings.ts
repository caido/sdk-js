import type * as Types from "./types.js";

import type { TypedDocumentNode as DocumentNode } from "@graphql-typed-document-node/core";
export type InstanceSettingsFullFragment = {
  analytic: { enabled: boolean; cloud: boolean; local: boolean };
  onboarding: { analytic: boolean };
};

export type InstanceSettingsQueryVariables = Types.Exact<{
  [key: string]: never;
}>;

export type InstanceSettingsQuery = {
  instanceSettings: {
    analytic: { enabled: boolean; cloud: boolean; local: boolean };
    onboarding: { analytic: boolean };
  };
};

export type SetInstanceSettingsMutationVariables = Types.Exact<{
  input: Types.SetInstanceSettingsInput;
}>;

export type SetInstanceSettingsMutation = {
  setInstanceSettings: {
    settings: {
      analytic: { enabled: boolean; cloud: boolean; local: boolean };
      onboarding: { analytic: boolean };
    };
  };
};

export const InstanceSettingsFullFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "InstanceSettingsFull" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "InstanceSettings" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "analytic" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "enabled" } },
                { kind: "Field", name: { kind: "Name", value: "cloud" } },
                { kind: "Field", name: { kind: "Name", value: "local" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "onboarding" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "analytic" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<InstanceSettingsFullFragment, unknown>;
export const InstanceSettingsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "InstanceSettings" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "instanceSettings" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "FragmentSpread",
                  name: { kind: "Name", value: "InstanceSettingsFull" },
                },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "InstanceSettingsFull" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "InstanceSettings" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "analytic" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "enabled" } },
                { kind: "Field", name: { kind: "Name", value: "cloud" } },
                { kind: "Field", name: { kind: "Name", value: "local" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "onboarding" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "analytic" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  InstanceSettingsQuery,
  InstanceSettingsQueryVariables
>;
export const SetInstanceSettingsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "SetInstanceSettings" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "SetInstanceSettingsInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "setInstanceSettings" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "settings" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "InstanceSettingsFull" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "InstanceSettingsFull" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "InstanceSettings" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "analytic" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "enabled" } },
                { kind: "Field", name: { kind: "Name", value: "cloud" } },
                { kind: "Field", name: { kind: "Name", value: "local" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "onboarding" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "analytic" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetInstanceSettingsMutation,
  SetInstanceSettingsMutationVariables
>;
