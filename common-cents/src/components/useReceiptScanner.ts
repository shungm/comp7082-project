import { useState } from 'react';
import { Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { parseReceiptText, ParsedReceipt } from './receiptParser';
import * as FileSystem from 'expo-file-system/legacy';
import { getSavedCategories } from '../db/database';

// Add OCR.space API key to OCR_API_KEY = ''
const OCR_API_KEY = '';
const OCR_ENDPOINT = 'https://api.ocr.space/parse/image';

// Photo sent to OCR.space to be parsed. Text string returned.
const recognizeText = async (uri: string): Promise<string> => {
  if(!OCR_API_KEY){
    throw new Error('Missing API key.');
  }

// Resize image so within OCR.space free size limit. 
  const resized = await ImageManipulator.manipulateAsync(
    uri,[{ resize: { width: 1200 } }], { 
       compress: 0.6,
       format: ImageManipulator.SaveFormat.JPEG, 
       base64: true 
    },
  );
  
  if(!resized.base64){
    throw new Error('Photo could not be converted to base64');
  }

  // Build form data for OCR.space API request
  const fields: Record<string, string> = {
    base64Image: 'data:image/jpeg;base64,' + resized.base64,
    language: 'eng',
    OCREngine: '2',
    scale: 'true',
    isTable: 'true',
  };

  // Convert fields to URL-encoded string for fetch request
let requestBody = '';

for(const key in fields){
  const value = fields[key];

  if(requestBody !== ''){
    requestBody += '&';
  }

  requestBody += encodeURIComponent(key) + '=' + encodeURIComponent(value);
}

  // Send request to OCR.space API
  const response = await fetch(OCR_ENDPOINT, {
    method: 'POST',
    headers: {apikey: OCR_API_KEY,
              'Content-Type': 'application/x-www-form-urlencoded',
              },
    body: requestBody,
  });
  
  if(!response.ok) {
    throw new Error(`OCR status ${response.status}.`);
  }

  const data = await response.json();

  if(data.IsErroredOnProcessing) {
    throw new Error(String(data.ErrorMessage ?? 'Unknown error.'));
  }

  // Pull text out of the first result if exists
  if(data.ParsedResults && data.ParsedResults.length > 0){
    const receiptText = data.ParsedResults[0].ParsedText;

    if(receiptText){
      return receiptText;
    }
  }

return '';
};

// Ask user if they want to save photo to device
const askToSavePhoto = (): Promise<boolean> => {
  return new Promise((resolve) => {
    Alert.alert('Save Receipt?', 'Do you want to save a copy of the receipt photo to your device?', [
      { text: 'No', onPress: () => resolve(false), style: 'cancel' },
      { text: 'Yes', onPress: () => resolve(true) },
    ], { cancelable: false });
  });
};

// Copy photo from temp cache to the application's own folder
const savePhototoAppFolder = async (uri: string): Promise<string | null> => {
  try{
    const appFolder = FileSystem.documentDirectory + 'receipts/';
    await FileSystem.makeDirectoryAsync(appFolder, { intermediates: true });

    const newPath = appFolder + 'receipt-' + Date.now() + '.jpg';
    await FileSystem.copyAsync({ from: uri, to: newPath });

    return newPath;
  } catch(error){
    console.error('Error saving photo:', error);
    return null;
  }
};

// scanReceipt called on button press. Opens camera, takes photo, sends to OCR.space, parses text, and returns parsed data.
export const useReceiptScanner = (onParsed: (data: ParsedReceipt) => void, currentUser: string,) => {
  const [isScanning, setIsScanning] = useState(false);

  const scanReceipt = async () => {
    try {
      // Start scanning
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      
      // If permission denied, show alert and stop
      if(permission.status !== 'granted'){
        Alert.alert('Camera permission denied',
                    'Enable camera permissions in settings to scan receipts',
                    [
                      {text: 'Cancel', style: 'cancel'}, 
                      {text: 'Open settings', onPress: () => Linking.openSettings()},
                    ],
                  );
        return;
      }

      // Opens camera and takes photo. Returns URI of photo.
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
      });

      if (result.canceled || result.assets.length === 0) return;

      // Scan text from photo
      setIsScanning(true);
      const text = await recognizeText(result.assets[0].uri);

      // Extract the merchant name, total, items, etc. from scanned text
      const parsed = parseReceiptText(text, getSavedCategories(currentUser));

      // If no title or amount found, show alert and return
      if(!parsed.amount && !parsed.title){
        Alert.alert('Could Not Read Receipt', 'Try taking photo again',);
        
        return;
      }
      
      // Ask user if they want to save photo to device
      let photoUri: string | null = null;
      const wantToSavePhoto = await askToSavePhoto();

      if(wantToSavePhoto){
        // Save photo to app folder and get new URI
        photoUri = await savePhototoAppFolder(result.assets[0].uri);

        if(!photoUri){
          Alert.alert('Could Not Save Photo', 'Photo could not be saved to device.');
        }
      }

      onParsed({ ...parsed, photoUri});
    } catch (error) {
      // Handle error when something bad happens
      console.error('Receipt scan error:', error);

      let errorMessage = 'Something went wrong.';

      if(error instanceof Error){
        errorMessage = error.message;
      }

      Alert.alert('Scan failed', errorMessage);
      
    } finally {
      // Re-enables scan button by stopping scan whether succeed or fail
      setIsScanning(false);
    }
  };

  return { scanReceipt, isScanning };
};
