import { Modal, Pressable, Text, TouchableOpacity, View } from 'react-native'
import { PERSONAS, type PersonaId } from '@/lib/types'
import { colors } from '@/lib/theme'

interface Props {
  visible: boolean
  activePersonaId: PersonaId
  onSelect: (id: PersonaId) => void
  onClose: () => void
}

export function PersonaSheet({ visible, activePersonaId, onSelect, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}
        onPress={onClose}
      >
        <Pressable
          style={{
            backgroundColor: colors.bgElevated,
            borderTopLeftRadius: 18,
            borderTopRightRadius: 18,
            borderWidth: 1,
            borderColor: colors.line,
            padding: 20,
            paddingBottom: 36,
          }}
        >
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: 14 }} />
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: 12 }}>Switch coach</Text>
          {PERSONAS.map((p) => {
            const active = p.id === activePersonaId
            return (
              <TouchableOpacity
                key={p.id}
                onPress={() => onSelect(p.id)}
                style={{
                  paddingVertical: 13,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={{ fontSize: 15, fontWeight: active ? '700' : '500', color: active ? colors.accent : colors.ink }}>
                    {p.label}
                  </Text>
                  <Text style={{ fontSize: 13, color: colors.ink2, marginTop: 2 }}>{p.blurb}</Text>
                </View>
                {active && <Text style={{ color: colors.accent, fontSize: 16 }}>✓</Text>}
              </TouchableOpacity>
            )
          })}
        </Pressable>
      </Pressable>
    </Modal>
  )
}
