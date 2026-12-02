import React, {useState} from 'react';
import {View, Text, Image, Pressable, Modal, StyleSheet} from 'react-native';
import {Feather} from '@expo/vector-icons';
import {BLUE} from '../constants/theme';

interface ReceiptIconsProps{
  iconName: React.ComponentProps<typeof Feather>['name'];
  receiptUri?: string | null;
  size?: number;
  backgroundColor?: string;
  iconColor?: string;
}

export const ReceiptIcon: React.FC<ReceiptIconsProps> = ({
  iconName,
  receiptUri,
  size = 48,
  backgroundColor = '#E8F0FF',
  iconColor = BLUE,
}) => {
  const [showFull, setShowFull] = useState(false);

  // Styles for the icon box for both states (no photo and photo present)
  const boxStyle = {
    width: size,
    height: size,
    borderRadius: size * 0.3,
    backgroundColor: backgroundColor,};

    // Styles for the icon itself
    if (!receiptUri) {
     return (<View style={[styles.box, boxStyle]}>
                <Feather name={iconName} size={size * 0.44} color={iconColor} />
            </View>);
  }

    return (<>
      <Pressable style={[styles.box, boxStyle]} onPress={() => setShowFull(true)}>
        <Image source={{ uri: receiptUri }} style={styles.thumbnail} resizeMode="cover" />
      </Pressable>

      <Modal
        visible={showFull}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFull(false)}>

        <Pressable style={styles.overlay} onPress={() => setShowFull(false)}>
          <Image source={{ uri: receiptUri }} style={styles.fullImage} resizeMode="contain" />
          <Text style={styles.closeText}>Tap anywhere to close</Text>
        </Pressable>
      </Modal>
    </>);
};

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  fullImage: {
    width: '100%',
    height: '85%',
  },
  closeText: {
    color: '#FFFFFF',
    marginTop: 12,
    fontSize: 14,
  },
});